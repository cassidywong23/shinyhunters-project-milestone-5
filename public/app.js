const form = document.querySelector('#search-form');
const input = document.querySelector('#search-input');
const bedsInput = document.querySelector('#beds-input');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
const resultCount = document.querySelector('#result-count');

function makeListingCard(listing) {
  const card = document.createElement('article');
  card.className = 'listing-card';

  const imageFrame = document.createElement('div');
  imageFrame.className = 'image-frame';
  if (listing.photo) {
    const image = document.createElement('img');
    image.src = listing.photo;
    image.alt = listing.name;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      const placeholder = document.createElement('div');
      placeholder.className = 'image-placeholder';
      placeholder.textContent = 'Photo unavailable';
      image.replaceWith(placeholder);
    }, { once: true });
    imageFrame.append(image);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'image-placeholder';
    placeholder.textContent = 'Photo unavailable';
    imageFrame.append(placeholder);
  }

  const details = document.createElement('div');
  details.className = 'listing-details';
  const location = [listing.neighborhood, listing.city].filter(Boolean).join(' · ');
  const locationLabel = document.createElement('p');
  locationLabel.className = 'listing-location';
  const bedCount = listing.beds === null
    ? ''
    : `${listing.beds} ${listing.beds === 1 ? 'bed' : 'beds'}`;
  locationLabel.textContent = [location, bedCount].filter(Boolean).join(' · ') || 'A lovely place to stay';

  const name = document.createElement('h3');
  name.textContent = listing.name;

  const summary = document.createElement('div');
  summary.className = 'listing-summary';
  const price = document.createElement('p');
  price.className = 'listing-price';
  if (listing.price === null) {
    price.textContent = 'Price unavailable';
  } else {
    price.append(
      document.createTextNode(`$${listing.price.toLocaleString('en-US', { maximumFractionDigits: 2 })} `)
    );
    const nightlyLabel = document.createElement('span');
    nightlyLabel.textContent = '/ night';
    price.append(nightlyLabel);
  }

  const rating = document.createElement('p');
  rating.className = 'listing-rating';
  rating.textContent = listing.rating === null ? 'No rating yet' : `★ ${(listing.rating / 10).toFixed(1)} / 10`;

  summary.append(price, rating);
  details.append(locationLabel, name, summary);
  card.append(imageFrame, details);
  return card;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = input.value.trim();
  const minBeds = bedsInput.value.trim();

  if (!query) {
    results.replaceChildren();
    resultCount.textContent = '';
    status.textContent = 'Enter a city or neighborhood to find matching stays, then narrow by beds.';
    input.focus();
    return;
  }

  status.textContent = 'Finding stays…';
  resultCount.textContent = '';
  results.replaceChildren();

  try {
    const searchParams = new URLSearchParams({ q: query });
    if (minBeds) {
      searchParams.set('minBeds', minBeds);
    }
    const response = await fetch(`/api/listings?${searchParams}`);
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Search failed.');
    }

    if (payload.length === 0) {
      const bedNote = minBeds ? ` with at least ${minBeds} beds` : '';
      status.textContent = `No stays found for “${query}”${bedNote}. Try another search.`;
      return;
    }

    status.textContent = '';
    resultCount.textContent = `${payload.length} ${payload.length === 1 ? 'stay' : 'stays'}`;
    results.append(...payload.map(makeListingCard));
  } catch (error) {
    status.textContent = error.message || 'Could not load stays. Please try again.';
  }
});
