import mongoose from 'mongoose';
import Listing from '../../../database/models/Listing.js';
import User from '../../../database/models/User.js';
import Favorite from '../../../database/models/Favorite.js';
import { uploadProductImage, deleteProductImage } from '../utils/cloudinary.js';
import { getOrSet, delByPrefix } from '../utils/cache.js';
import { safeUser } from './authController.js';
import { getPublicHomepageContent } from './homepageController.js';

const allowedCategories = ['books', 'electronics', 'stationery', 'hostel', 'chairs and tables', 'chairs_and_tables', 'cycles', 'other'];
const cardFields = '_id title pricePaise condition category images.url createdAt';

function getBlockedSellerIds(campusCode) {
  return getOrSet(`blocked-sellers:${campusCode}`, 60_000, () =>
    User.find({ status: 'blocked', campusCode }).distinct('_id')
  );
}

function buildMarketplaceFilter(campusCode, blockedSellerIds, query) {
  const filter = {
    campusCode,
    moderationStatus: 'visible',
    deletedAt: null,
    status: 'available'
  };
  if (blockedSellerIds.length > 0) {
    filter.sellerId = { $nin: blockedSellerIds };
  }
  if (query.category && allowedCategories.includes(query.category)) {
    filter.category = query.category;
  }
  if (typeof query.q === 'string' && query.q.trim()) {
    if (query.q.length > 100) {
      throw Object.assign(new Error('Search must be at most 100 characters'), { status: 400 });
    }
    filter.title = { $regex: query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  }
  return filter;
}

async function uploadImagesParallel(files) {
  const results = await Promise.allSettled(files.map(file => uploadProductImage(file.buffer)));
  const uploaded = [];
  let failed = false;
  for (const result of results) {
    if (result.status === 'fulfilled') uploaded.push(result.value);
    else failed = true;
  }
  if (failed) {
    await Promise.all(uploaded.map(img => deleteProductImage(img.publicId)));
    throw new Error('Image upload failed');
  }
  return uploaded;
}

export async function getListings(req, res) {
  // Return current user's listings if mine=true
  if (req.query.mine === 'true') {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 50));
    const mineFilter = {
      sellerId: req.user._id,
      campusCode: req.user.campusCode,
      deletedAt: null
    };
    const myListings = await Listing.find(mineFilter)
      .select('_id title pricePaise category condition handoverLocation description status images.url createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit + 1)
      .lean();

    return res.json({
      success: true,
      listings: myListings.slice(0, limit),
      pagination: { page, limit, hasMore: myListings.length > limit }
    });
  }

  const blockedSellerIds = await getBlockedSellerIds(req.user.campusCode);
  let filter;
  try {
    filter = buildMarketplaceFilter(req.user.campusCode, blockedSellerIds, req.query);
  } catch (err) {
    return res.status(err.status || 400).json({ message: err.message });
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  const rows = await Listing.find(filter)
    .select(cardFields)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit + 1)
    .lean();

  res.json({
    success: true,
    college: req.user.college,
    campusCode: req.user.campusCode,
    listings: rows.slice(0, limit),
    pagination: { page, limit, hasMore: rows.length > limit }
  });
}

export async function getHomeBootstrap(req, res) {
  const blockedSellerIds = await getBlockedSellerIds(req.user.campusCode);
  let mainFilter;
  try {
    mainFilter = buildMarketplaceFilter(req.user.campusCode, blockedSellerIds, req.query);
  } catch (err) {
    return res.status(err.status || 400).json({ message: err.message });
  }

  const booksFilter = buildMarketplaceFilter(req.user.campusCode, blockedSellerIds, { category: 'books' });
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  const [user, rows, studyMaterial, favorites, content] = await Promise.all([
    safeUser(req.user),
    Listing.find(mainFilter).select(cardFields).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit + 1).lean(),
    Listing.find(booksFilter).select(cardFields).sort({ createdAt: -1 }).limit(4).lean(),
    Favorite.find({ userId: req.user._id }).select('listingId -_id').lean(),
    getPublicHomepageContent()
  ]);

  res.json({
    success: true,
    user,
    listings: rows.slice(0, limit),
    pagination: { page, limit, hasMore: rows.length > limit },
    studyMaterial,
    favoriteIds: favorites.map(f => String(f.listingId)),
    content
  });
}

export async function getListingById(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid listing ID' });
  }

  const withMeta = req.query?.withMeta === '1';
  const [listing, user, fav] = await Promise.all([
    Listing.findOne({
      _id: req.params.id,
      campusCode: req.user.campusCode,
      moderationStatus: 'visible',
      deletedAt: null
    }).select('-__v -moderationReason -deletedAt -images.publicId').populate('sellerId', 'name phone college department year status').lean(),
    withMeta ? safeUser(req.user) : null,
    withMeta ? Favorite.exists({ userId: req.user._id, listingId: req.params.id }) : null
  ]);

  if (!listing || listing.sellerId?.status === 'blocked') {
    const exists = await Listing.exists({ _id: req.params.id, moderationStatus: 'visible', deletedAt: null });
    return res.status(exists ? 403 : 404).json({ success: false, message: exists ? 'Listing is unavailable' : 'Listing not found' });
  }
  if (listing.sellerId) delete listing.sellerId.status;

  if (withMeta) {
    return res.json({ success: true, listing, user, isFavorite: Boolean(fav) });
  }
  res.json({ success: true, listing });
}

export async function createListing(req, res) {
  const { title, description, category, condition, price, handoverLocation, location, brand, semester } = req.body || {};

  // Image limit verification: minimum 1, maximum 2
  if (!req.files || req.files.length < 1 || req.files.length > 2) {
    return res.status(400).json({ success: false, message: 'Provide 1 or 2 product images' });
  }

  if (typeof title !== 'string' || !title.trim() || title.trim().length > 150) {
    return res.status(400).json({ success: false, message: 'Title is required (max 150 characters)' });
  }

  const allowedCategories = ['books', 'electronics', 'stationery', 'hostel', 'chairs and tables', 'chairs_and_tables', 'cycles', 'other'];
  if (!category || !allowedCategories.includes(category)) {
    return res.status(400).json({ success: false, message: 'Valid category is required' });
  }

  const normCondition = condition === 'brand-new' ? 'new' : condition;
  const allowedConditions = ['new', 'like-new', 'good', 'fair'];
  if (!normCondition || !allowedConditions.includes(normCondition)) {
    return res.status(400).json({ success: false, message: 'Valid condition is required' });
  }

  const numPrice = Number(price);
  if (Number.isNaN(numPrice) || numPrice < 0) {
    return res.status(400).json({ success: false, message: 'Valid non-negative price is required' });
  }

  const finalLocation = (handoverLocation || location || req.user.college).trim();
  if (!finalLocation || finalLocation.length > 200) {
    return res.status(400).json({ success: false, message: 'Handover location is required (max 200 characters)' });
  }

  // Upload processed images (max 2) to Cloudinary in parallel
  let uploadedImages = [];
  try {
    uploadedImages = await uploadImagesParallel(req.files);
  } catch {
    return res.status(502).json({ success: false, message: 'Product image upload failed' });
  }

  try {
    const listing = new Listing({
      sellerId: req.user._id,
      title: title.trim(),
      description: description ? description.trim() : '',
      category,
      condition: normCondition,
      pricePaise: Math.round(numPrice * 100),
      college: req.user.college,
      campusCode: req.user.campusCode,
      handoverLocation: finalLocation,
      images: uploadedImages,
      brand: brand ? String(brand).trim() : undefined,
      semester: semester ? Number(semester) : undefined
    });

    await listing.save();
    delByPrefix('admin-dashboard:');
    res.status(201).json({ success: true, listing });
  } catch (dbError) {
    await Promise.all(uploadedImages.map(img => deleteProductImage(img.publicId)));
    throw dbError;
  }
}

export async function updateListing(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid listing ID' });
  }

  const listing = await Listing.findOne({ _id: req.params.id, campusCode: req.user.campusCode, deletedAt: null });
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  // SECURITY: Only the owner can edit
  if (listing.sellerId.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Only the listing owner can edit this item' });
  }

  // Manual mark as sold by seller
  if (req.body && req.body.status !== undefined) {
    if (req.body.status !== 'sold') {
      return res.status(400).json({ success: false, message: 'Listing status can only be manually marked as sold' });
    }
    const updated = await Listing.findOneAndUpdate(
      { _id: listing._id, sellerId: req.user._id, campusCode: req.user.campusCode, deletedAt: null, status: 'available' },
      { $set: { status: 'sold' }, $inc: { __v: 1 } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(409).json({ success: false, message: 'Listing is already sold or unavailable' });
    }
    delByPrefix('admin-dashboard:');
    return res.json({ success: true, listing: updated });
  }

  if (listing.status !== 'available') return res.status(409).json({ message: 'Sold listings cannot be edited' });

  const { title, description, category, condition, price, handoverLocation, location } = req.body || {};

  if (title !== undefined) {
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 150) {
      return res.status(400).json({ success: false, message: 'Title must be 1 to 150 characters' });
    }
    listing.title = title.trim();
  }

  if (description !== undefined) {
    listing.description = typeof description === 'string' ? description.trim().slice(0, 3000) : '';
  }

  if (category !== undefined) {
    const allowedCategories = ['books', 'electronics', 'stationery', 'hostel', 'chairs and tables', 'chairs_and_tables', 'cycles', 'other'];
    if (!allowedCategories.includes(category)) {
      return res.status(400).json({ success: false, message: 'Invalid category' });
    }
    listing.category = category;
  }

  if (condition !== undefined) {
    const norm = condition === 'brand-new' ? 'new' : condition;
    const allowedConditions = ['new', 'like-new', 'good', 'fair'];
    if (!allowedConditions.includes(norm)) {
      return res.status(400).json({ success: false, message: 'Invalid condition' });
    }
    listing.condition = norm;
  }

  if (price !== undefined) {
    const numPrice = Number(price);
    if (Number.isNaN(numPrice) || numPrice < 0) {
      return res.status(400).json({ success: false, message: 'Price must be a non-negative number' });
    }
    listing.pricePaise = Math.round(numPrice * 100);
  }

  if (handoverLocation !== undefined || location !== undefined) {
    const loc = (handoverLocation || location || '').trim();
    if (!loc || loc.length > 200) {
      return res.status(400).json({ success: false, message: 'Handover location must be 1 to 200 characters' });
    }
    listing.handoverLocation = loc;
  }

  // Handle image updates if new files are uploaded
  const oldImages = [...listing.images];
  let newImages = [];
  if (req.files && req.files.length > 0) {
    try {
      newImages = await uploadImagesParallel(req.files);
      listing.images = newImages;
    } catch {
      return res.status(502).json({ success: false, message: 'Image upload failed' });
    }
  }

  try {
    await listing.save();
  } catch (error) {
    await Promise.all(newImages.map(image => deleteProductImage(image.publicId)));
    throw error;
  }
  if (newImages.length) await Promise.all(oldImages.map(image => deleteProductImage(image.publicId)));
  delByPrefix('admin-dashboard:');
  res.json({ success: true, listing });
}

export async function deleteListing(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid listing ID' });
  }

  const listing = await Listing.findOne({ _id: req.params.id, campusCode: req.user.campusCode, deletedAt: null });
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  // SECURITY: Only the owner can delete
  if (listing.sellerId.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Only the listing owner can delete this item' });
  }

  const removed = await Listing.findOneAndUpdate(
    { _id: listing._id, sellerId: req.user._id, campusCode: req.user.campusCode, deletedAt: null, status: 'available' },
    { $set: { deletedAt: new Date(), images: [] }, $inc: { __v: 1 } }
  );
  if (!removed) return res.status(409).json({ success: false, message: 'Only available listings can be deleted' });
  await Promise.all((listing.images || []).map(image => deleteProductImage(image.publicId)));
  delByPrefix('admin-dashboard:');
  res.json({ success: true, message: 'Listing deleted successfully' });
}
