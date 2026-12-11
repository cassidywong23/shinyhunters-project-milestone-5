const form = document.querySelector('#search-form');
const input = document.querySelector('#search-input');
const minBedsInput = document.querySelector('#min-beds');
const maxBedsInput = document.querySelector('#max-beds');
const minBedsValue = document.querySelector('#min-beds-value');
const maxBedsValue = document.querySelector('#max-beds-value');
const bedRangeSummary = document.querySelector('#bed-range-summary');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
const resultCount = document.querySelector('#result-count');
const loadMoreButton = document.querySelector('#load-more');
const tripBoard = document.querySelector('#trip-board');
const boardStatus = document.querySelector('#board-status');
let activeSearch = null;

function describeBedRange(minBeds, maxBeds) {
  if (minBeds === 0 && maxBeds === 25) {
    return 'Any beds';
  }
  if (minBeds === maxBeds) {
    return `${minBeds} ${minBeds === 1 ? 'bed' : 'beds'}`;
  }
  if (minBeds === 0) {
    return `Up to ${maxBeds} beds`;
  }
  if (maxBeds === 25) {
    return `${minBeds}+ beds`;
  }
  return `${minBeds}–${maxBeds} beds`;
}

function updateBedRange(changedRange) {
  let minBeds = Number(minBedsInput.value);
  let maxBeds = Number(maxBedsInput.value);

  if (minBeds > maxBeds) {
    if (changedRange === 'min') {
      maxBeds = minBeds;
      maxBedsInput.value = String(maxBeds);
    } else {
      minBeds = maxBeds;
      minBedsInput.value = String(minBeds);
    }
  }

  minBedsValue.textContent = String(minBeds);
  maxBedsValue.textContent = String(maxBeds);
  bedRangeSummary.textContent = describeBedRange(minBeds, maxBeds);
}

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

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'add-to-board';
  addButton.textContent = 'Add to trip board';
  addButton.addEventListener('click', () => addListingToBoard(listing, addButton));
  details.append(addButton);

  const bookingForm = document.createElement('form');
  bookingForm.className = 'booking-form';
  const nightLabel = document.createElement('label');
  nightLabel.textContent = 'Book a night';
  const nightInput = document.createElement('input');
  nightInput.type = 'date';
  nightInput.min = new Date().toISOString().slice(0, 10);
  nightInput.required = true;
  nightInput.setAttribute('aria-label', `Night to book for ${listing.name}`);
  nightLabel.append(nightInput);

  const bookingButton = document.createElement('button');
  bookingButton.type = 'submit';
  bookingButton.className = 'book-night';
  bookingButton.textContent = 'Book this night';
  const bookingStatus = document.createElement('p');
  bookingStatus.className = 'booking-status';
  bookingStatus.setAttribute('role', 'status');
  bookingStatus.setAttribute('aria-live', 'polite');
  bookingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    bookNight(listing, nightInput.value, bookingStatus, bookingButton);
  });
  bookingForm.append(nightLabel, bookingButton, bookingStatus);
  details.append(bookingForm);

  card.append(imageFrame, details);
  return card;
}

async function loadListings(append = false) {
  if (!append) {
    const query = input.value.trim();
    const minBeds = Number(minBedsInput.value);
    const maxBeds = Number(maxBedsInput.value);

    if (!query) {
      results.replaceChildren();
      resultCount.textContent = '';
      loadMoreButton.hidden = true;
      status.textContent = 'Enter a city or neighborhood to find matching stays, then narrow by beds.';
      input.focus();
      return;
    }

    const hasBedFilter = minBeds > 0 || maxBeds < 25;
    activeSearch = {
      query,
      minBeds: hasBedFilter ? minBeds : undefined,
      maxBeds: hasBedFilter ? maxBeds : undefined
    };
    status.textContent = 'Finding stays…';
    resultCount.textContent = '';
    results.replaceChildren();
    loadMoreButton.hidden = true;
  }

  if (!activeSearch) {
    return;
  }

  const offset = append ? results.childElementCount : 0;
  const searchParams = new URLSearchParams({
    q: activeSearch.query,
    offset: String(offset)
  });
  if (activeSearch.minBeds !== undefined) {
    searchParams.set('minBeds', activeSearch.minBeds);
  }
  if (activeSearch.maxBeds !== undefined) {
    searchParams.set('maxBeds', activeSearch.maxBeds);
  }
  loadMoreButton.disabled = true;
  try {
    const response = await fetch(`/api/listings?${searchParams}`);
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Search failed.');
    }
    if (!Array.isArray(payload.listings) || typeof payload.hasMore !== 'boolean') {
      throw new Error('The search response was invalid. Please try again.');
    }

    if (payload.listings.length === 0 && !append) {
      const bedNote = activeSearch.minBeds === undefined
        ? ''
        : ` in the ${describeBedRange(activeSearch.minBeds, activeSearch.maxBeds).toLowerCase()} range`;
      status.textContent = `No stays found for “${activeSearch.query}”${bedNote}. Try another search.`;
      return;
    }

    status.textContent = '';
    results.append(...payload.listings.map(makeListingCard));
    const shown = results.childElementCount;
    resultCount.textContent = `Showing ${shown}${payload.hasMore ? '+' : ''} stays`;
    loadMoreButton.hidden = !payload.hasMore;
  } catch (error) {
    status.textContent = error.message || 'Could not load stays. Please try again.';
  } finally {
    loadMoreButton.disabled = false;
  }
}

function makeBoardCard(listing) {
  const card = document.createElement('article');
  card.className = 'board-card';

  const photo = document.createElement('div');
  photo.className = 'board-photo';
  if (listing.photo) {
    const image = document.createElement('img');
    image.src = listing.photo;
    image.alt = listing.name;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      image.remove();
      photo.textContent = 'Photo unavailable';
    }, { once: true });
    photo.append(image);
  } else {
    photo.textContent = 'Photo unavailable';
  }

  const details = document.createElement('div');
  details.className = 'board-details';
  const location = [listing.neighborhood, listing.city].filter(Boolean).join(' · ');
  const locationLabel = document.createElement('p');
  locationLabel.className = 'board-location';
  locationLabel.textContent = location || 'A lovely place to stay';

  const name = document.createElement('h3');
  name.textContent = listing.name;

  const vote = document.createElement('button');
  vote.type = 'button';
  vote.className = 'vote-button';
  vote.setAttribute('aria-label', `Vote for ${listing.name}`);
  const voteCount = document.createElement('strong');
  voteCount.textContent = String(listing.votes);
  const voteLabel = document.createElement('span');
  voteLabel.textContent = listing.votes === 1 ? 'vote' : 'votes';
  vote.append(voteCount, voteLabel);
  vote.addEventListener('click', () => voteForListing(listing.id, voteCount, voteLabel, vote));

  details.append(locationLabel, name);
  card.append(photo, details, vote);
  return card;
}

async function loadTripBoard() {
  boardStatus.textContent = 'Loading the shared board…';
  try {
    const response = await fetch('/api/trip-board');
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Could not load the trip board.');
    }
    tripBoard.replaceChildren(...payload.listings.map(makeBoardCard));
    boardStatus.textContent = payload.listings.length === 0
      ? 'No stays have been added yet. Search for a stay, then add it to the board.'
      : '';
  } catch (error) {
    boardStatus.textContent = error.message || 'Could not load the trip board.';
  }
}

async function addListingToBoard(listing, button) {
  button.disabled = true;
  button.textContent = 'Adding…';
  try {
    const response = await fetch('/api/trip-board', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(listing)
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Could not add the listing.');
    }
    await loadTripBoard();
    button.textContent = payload.added ? 'Added to board' : 'Already on board';
    boardStatus.textContent = payload.added
      ? `Added “${listing.name}” to the shared trip board.`
      : `“${listing.name}” is already on the shared trip board.`;
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Try adding again';
    boardStatus.textContent = error.message || 'Could not add the listing.';
  }
}

async function bookNight(listing, night, status, button) {
  if (!night) {
    status.textContent = 'Choose a night first.';
    return;
  }

  button.disabled = true;
  button.textContent = 'Booking…';
  status.textContent = '';
  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingId: listing.listingId, night })
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Could not book this night.');
    }

    button.textContent = 'Booked';
    status.textContent = `Booked ${night} for ${listing.name}.`;
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Try booking again';
    status.textContent = error.message || 'Could not book this night.';
  }
}

async function voteForListing(id, voteCount, voteLabel, button) {
  button.disabled = true;
  try {
    const response = await fetch(`/api/trip-board/${encodeURIComponent(id)}/vote`, {
      method: 'POST'
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || 'Could not record the vote.');
    }
    await loadTripBoard();
  } catch (error) {
    button.disabled = false;
    boardStatus.textContent = error.message || 'Could not record the vote.';
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  loadListings();
});

minBedsInput.addEventListener('input', () => updateBedRange('min'));
maxBedsInput.addEventListener('input', () => updateBedRange('max'));
loadMoreButton.addEventListener('click', () => loadListings(true));
loadTripBoard();
