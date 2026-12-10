require('dotenv').config();

const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
const port = Number(process.env.PORT) || 3000;
const databaseName = process.env.MONGODB_DB || 'sample_airbnb';
const client = new MongoClient(process.env.MONGODB_URI);
const pageSize = 24;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

app.use(express.static('public'));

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
    name: 1,
    'address.market': 1,
    'address.suburb': 1,
    beds: 1,
    price: 1,
    'review_scores.review_scores_rating': 1,
    'images.picture_url': 1,
    _id: 0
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

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Add your database connection to .env.');
  }

  await client.connect();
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
