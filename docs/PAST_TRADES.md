# Trades to look back on

Code: `franchise/pastTrades.mts`, page: `pages/PastTrades.tsx` (League, History, Trades). Tests: `tests/js/pastTrades.test.cjs`. J30, first part.

`League.pastTrades` keeps every trade by the user, the club the user ran at the time first. At most 200, about 0.76 KB each. Careers without it open as before, and trades from before are not added.

## Then

`recordTrade` runs in `swap` before anybody moves. It copies name, position, age, overall, salary, salary kept, and the peak the user's staff expected (`projections`). It also keeps the pick with its condition and the club's place in the league. None of it changes later. The true potential is not in it. The user can write a reason for 30 days.

## Since

`followTrades` runs once a day after the games, and before a trade. It adds what changed in a player's season line, because that line mixes the clubs of a player who moves during a season. Regular season and playoffs are apart. It stops when the player leaves the new club.

`settlePicks` runs after the draft. It notes who was drafted with a traded pick and by whom. When a protected pick stays with its club, the pick a year later takes its place.

After 365 days the page compares the two sides. It gives the numbers and no verdict.

## Rival general managers

`rivals.mts` names an invented general manager for every club the user does not run. When the user takes over another club, the old one gets a manager by itself. Names never match an agent's. The style says what `youthBias` already does: above a third the club prefers young players and draft picks, below minus a third proven players, else neither. With club preferences off nobody has one. `tradesWith` lists the user's trades with a club. Nothing is saved.

M41 can build on it. Once managers can change clubs, who runs a club has to be saved.
