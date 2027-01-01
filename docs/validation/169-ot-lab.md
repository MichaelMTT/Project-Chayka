# S10 overtime goalie decision experiment

Run with Node 24 using `node --test tests/js/otGoalie169.test.cjs`. Only the test imports this lab.
It loads a separate instance of the session wrapper, redirects only that instance's match class,
then removes the loader hook. The production registry has no lab version. Re-pin this experiment
when freezing 0.35.0 or remove it after moving its acceptance tests to a successor.

The [NHL's account of Minnesota against Vegas](https://www.nhl.com/news/vegas-golden-knights-minnesota-wild-game-recap-march-30)
documents an intentional OT pull and the standings point lost when Vegas scored into the empty net.
The [league explains both formats](https://www.nhl.com/news/philadelphia-flyers-florida-panthers-could-need-play-in-game-297737130).
Full strength is three skaters per side for five minutes in regular-season overtime and five per
side for successive twenty-minute playoff periods. Penalties can change those counts.

Expiring a previous empty-net instruction is a coaching default. A goalie return is not claimed
to be mandatory. The buzzer still belongs to the old period. The new decision window begins with
the overtime period-start event. Seed 8085 ties with 144.7 seconds remaining. This experiment
deliberately preserves the remainder of regulation, including the manual pull, and checks the first
OT draw with and without a fresh command. Returning immediately after a tying goal would change
regulation and needs a separate coaching decision. No standings logic, viewer or career changes.
