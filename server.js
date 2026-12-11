require('dotenv').config();

const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
const port = Number(process.env.PORT) || 3000;
const databaseName = process.env.MONGODB_DB || 'sample_airbnb';
const client = new MongoClient(process.env.MONGODB_URI);
const pageSize = 24;
const appDatabaseName = process.env.APP_DB || 'info430_apps';
const team = process.env.TEAM;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

app.use(express.static('public'));
app.use(express.json({ limit: '32kb' }));

app.get('/api/listings', async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const minBedsParameter = req.query.minBeds;
  const maxBedsParameter = req.query.maxBeds;
  const offsetParameter = req.query.offset;

  if (!search) {
    return res.json({ listings: [], hasMore: false });
  }
  if (search.length > 80) {
    return res.status(400).json({ error: 'Search must be 80 characters or fewer.' });
  }

  let minBeds;
  if (minBedsParameter !== undefined && minBedsParameter !== '') {
    if (typeof minBedsParameter !== 'string') {
      return res.status(400).json({ error: 'Bed values must be whole numbers from 0 to 25.' });
    }

    minBeds = Number(minBedsParameter);
    if (!Number.isInteger(minBeds) || minBeds < 0 || minBeds > 25) {
      return res.status(400).json({ error: 'Bed values must be whole numbers from 0 to 25.' });
    }
  }

  let maxBeds;
  if (maxBedsParameter !== undefined && maxBedsParameter !== '') {
    if (typeof maxBedsParameter !== 'string') {
      return res.status(400).json({ error: 'Bed values must be whole numbers from 0 to 25.' });
    }

    maxBeds = Number(maxBedsParameter);
    if (!Number.isInteger(maxBeds) || maxBeds < 0 || maxBeds > 25) {
      return res.status(400).json({ error: 'Bed values must be whole numbers from 0 to 25.' });
    }
  }

  if (minBeds !== undefined && maxBeds !== undefined && minBeds > maxBeds) {
    return res.status(400).json({ error: 'Minimum beds cannot exceed maximum beds.' });
  }

  let offset = 0;
  if (offsetParameter !== undefined) {
    if (typeof offsetParameter !== 'string' || !/^\d+$/.test(offsetParameter)) {
      return res.status(400).json({ error: 'Result offset must be a non-negative whole number.' });
    }

    offset = Number(offsetParameter);
    if (!Number.isSafeInteger(offset) || offset > 10000) {
      return res.status(400).json({ error: 'Result offset is out of range.' });
    }
  }

  const pattern = escapeRegex(search);
  const filter = {
    $or: [
      { 'address.market': { $regex: pattern, $options: 'i' } },
      { 'address.suburb': { $regex: pattern, $options: 'i' } }
    ]
  };
  const hasBedFilter = minBeds !== undefined || maxBeds !== undefined;
  if (hasBedFilter) {
    filter.beds = {};
    if (minBeds !== undefined) {
      filter.beds.$gte = minBeds;
    }
    if (maxBeds !== undefined) {
      filter.beds.$lte = maxBeds;
    }
  }
  const projection = {
    _id: 1,
    name: 1,
    'address.market': 1,
    'address.suburb': 1,
    beds: 1,
    price: 1,
    'review_scores.review_scores_rating': 1,
    'images.picture_url': 1
  };
  const sort = hasBedFilter ? { beds: 1, name: 1 } : { name: 1 };

  try {
    const documents = await client.db(databaseName)
      .collection('listingsAndReviews')
      .find(filter, { projection })
      .sort(sort)
      .skip(offset)
      .limit(pageSize + 1)
      .toArray();

    const hasMore = documents.length > pageSize;
    const listings = documents.slice(0, pageSize).map((document) => {
      const price = document.price ? Number(document.price.toString()) : null;
      const rating = document.review_scores?.review_scores_rating;

      return {
        listingId: document._id.toString(),
        name: document.name || 'Unnamed listing',
        city: document.address?.market || '',
        neighborhood: document.address?.suburb || '',
        beds: Number.isFinite(document.beds) ? document.beds : null,
        price: Number.isFinite(price) ? price : null,
        rating: Number.isFinite(rating) ? rating : null,
        photo: document.images?.picture_url || ''
      };
    });

    return res.json({ listings, hasMore });
  } catch (error) {
    console.error('Listing search failed:', error.message);
    return res.status(500).json({ error: 'Listings could not be loaded. Please try again.' });
  }
});

function tripBoardCollection() {
  if (!team) {
    throw new Error('TEAM is missing.');
  }
  return client.db(appDatabaseName).collection(`${team}_trip_board`);
}

function bookingCollection() {
  if (!team) {
    throw new Error('TEAM is missing.');
  }
  return client.db(appDatabaseName).collection(`${team}_bookings`);
}

function cleanBoardText(value, maximumLength) {
  return typeof value === 'string' ? value.trim().slice(0, maximumLength) : '';
}

function isValidNight(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

app.get('/api/trip-board', async (req, res) => {
  try {
    const listings = await tripBoardCollection()
      .find({}, { projection: { listingKey: 0 } })
      .sort({ votes: -1, name: 1 })
      .toArray();

    return res.json({
      listings: listings.map((listing) => ({
        id: listing._id.toString(),
        listingId: listing.listingId,
        name: listing.name,
        city: listing.city,
        neighborhood: listing.neighborhood,
        beds: listing.beds,
        price: listing.price,
        rating: listing.rating,
        photo: listing.photo,
        votes: listing.votes
      }))
    });
  } catch (error) {
    console.error('Trip board load failed:', error.message);
    return res.status(500).json({ error: 'The shared trip board could not be loaded.' });
  }
});

app.post('/api/trip-board', async (req, res) => {
  const listing = req.body && typeof req.body === 'object' ? req.body : {};
  const name = cleanBoardText(listing.name, 160);
  const listingId = cleanBoardText(listing.listingId, 80);

  if (!name || !listingId) {
    return res.status(400).json({ error: 'A valid listing is required.' });
  }

  const beds = Number.isInteger(listing.beds) && listing.beds >= 0 && listing.beds <= 25
    ? listing.beds
    : null;
  const price = typeof listing.price === 'number' && Number.isFinite(listing.price) && listing.price >= 0
    ? listing.price
    : null;
  const rating = typeof listing.rating === 'number' && Number.isFinite(listing.rating) && listing.rating >= 0
    ? listing.rating
    : null;

  try {
    const collection = tripBoardCollection();
    const existing = await collection.findOne({ listingId });
    if (existing) {
      return res.json({ added: false, id: existing._id.toString() });
    }

    const result = await collection.insertOne({
      listingId,
      name,
      city: cleanBoardText(listing.city, 80),
      neighborhood: cleanBoardText(listing.neighborhood, 80),
      beds,
      price,
      rating,
      photo: cleanBoardText(listing.photo, 500),
      votes: 1,
      createdAt: new Date()
    });
    return res.status(201).json({ added: true, id: result.insertedId.toString() });
  } catch (error) {
    console.error('Trip board add failed:', error.message);
    return res.status(500).json({ error: 'The listing could not be added to the trip board.' });
  }
});

app.post('/api/bookings', async (req, res) => {
  const booking = req.body && typeof req.body === 'object' ? req.body : {};
  const listingId = typeof booking.listingId === 'string' ? booking.listingId.trim() : '';
  const night = booking.night;

  if (!listingId || listingId.length > 80 || !isValidNight(night)) {
    return res.status(400).json({ error: 'Choose a valid listing and night.' });
  }
  if (night < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: 'You cannot book a night in the past.' });
  }

  try {
    const listing = await client.db(databaseName)
      .collection('listingsAndReviews')
      .findOne({ _id: listingId }, { projection: { _id: 1 } });
    if (!listing) {
      return res.status(404).json({ error: 'That listing could not be found.' });
    }

    await bookingCollection().insertOne({
      listingId,
      night,
      createdAt: new Date()
    });
    return res.status(201).json({ booked: true, listingId, night });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'That night was just booked. Choose another night.' });
    }
    console.error('Booking failed:', error.message);
    return res.status(500).json({ error: 'The night could not be booked. Please try again.' });
  }
});

app.post('/api/trip-board/:id/vote', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid listing ID.' });
  }

  try {
    const result = await tripBoardCollection().findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $inc: { votes: 1 } },
      { returnDocument: 'after' }
    );
    if (!result) {
      return res.status(404).json({ error: 'That listing is not on the trip board.' });
    }
    return res.json({ id: req.params.id, votes: result.votes });
  } catch (error) {
    console.error('Trip board vote failed:', error.message);
    return res.status(500).json({ error: 'The vote could not be recorded.' });
  }
});

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Add your database connection to .env.');
  }

  await client.connect();
  if (!team) {
    throw new Error('TEAM is missing. Set TEAM to a value such as team7.');
  }
  await tripBoardCollection().createIndex(
    { listingId: 1 },
    { unique: true, sparse: true, name: 'unique_listing_id' }
  );
  await bookingCollection().createIndex(
    { listingId: 1, night: 1 },
    { unique: true, name: 'unique_booking_listing_night' }
  );
  const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  const url = process.env.CODESPACE_NAME && forwardingDomain
    ? `https://${process.env.CODESPACE_NAME}-${port}.${forwardingDomain}`
    : `http://localhost:${port}`;

  app.listen(port, () => {
    console.log(`App running at ${url}`);
  });
}

start().catch((error) => {
  console.error('Could not start the app:', error.message);
  process.exitCode = 1;
});
