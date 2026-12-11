# Prompt log

One line per request to the AI: date, the prompt, what it did. (The agent adds these; fix them if they are wrong.)

2026-12-10 — “Set up this project for me: ask me for the class password and put it in .env, set TEAM to my team (ask me), and run npm run check to make sure you can reach the database. Then look at a few real documents in sample_airbnb.listingsAndReviews and build my first page: a search box for city or neighborhood, showing the matching listings as cards with photo, name, price per night and rating. Start the app and tell me how to open it.” — Configured the local database settings and built a MongoDB-backed search page for Airbnb listings.

2026-12-10 — “Our app helps friends plan trips together through a bed filter and shared trip board where users can add and vote on listings. Our database challenge is preventing double bookings with a unique index. So we should do the first filter first.” — Added a minimum-beds filter to listing search and displayed bed counts on matching cards.

2026-12-10 — “Error. can we see the ones with the minum beds first then any other ones with more. cuz i put in 3 minium beds but saw some lsitings with 10 but if its group that knows they want 3 then it should be 3 bed listings first and then 4 and 5 ...” — Sorted filtered listings from the requested minimum upward and added pagination so larger-bed listings remain reachable.

2026-12-10 — “wait actually can we do a slider so we can do 3 to 5 beds for example” — Replaced the minimum-bed input with minimum and maximum bed sliders and added an inclusive bed-range filter.
2026-12-11 — “Our app: User: a group of friends planning a trip together. Feature 1: bed filter. Feature 2 (saves data): one shared trip board. Anyone can add a listing and vote on it, and the board is sorted by votes.” — Added an Add to trip board button, a team-specific MongoDB board, duplicate-safe listing adds, live vote controls, and a board sorted by vote count.
2026-12-11 — “add in **Database challenge: **no double booking. A unique index on (listingId, night) makes MongoDB refuse the second booking, even when two people click at the same instant.” — Added a one-night booking flow with a team-specific bookings collection, a unique compound index, and a clear conflict response when a night is already taken.

