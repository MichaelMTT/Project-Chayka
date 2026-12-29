# Calendar keyboard focus (#177)

Base 4091512, Linux Electron 45.8.2, temporary profile, 1024×768.
Run `npm run build:game` and then
`node node_modules/electron/cli.js tests/electron/calendarFocus.cjs --ozone-platform=headless --disable-gpu`.

Start with the eight-club seed 5 short bracket advanced to May 1, 2027.
Use Tab and Space for Continue and Tab to Advance the calendar. Down
advances a day. Stop temporarily replaces the picker. Before the fix,
focus fell to BODY on May 2 and a second Down left the date unchanged.
After the fix the picker regained focus and the second Down advanced
to May 3. End then advanced to draft day and Show pick 4 received focus.

Also ran the standalone keyboardSummer.cjs from 85cfb91 against this
build. After restoring May 1 and completing the draft, the picker
regained focus on July 1, September 20 and October 7. Headings still
received focus on July 8, July 14 and September 19. Save and Continue
reopened October 7. No renderer errors. Windows and assistive technology
remain untested.
