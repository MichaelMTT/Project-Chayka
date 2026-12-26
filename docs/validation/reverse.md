# Reverse breakout on live 0.8.0

For each opponent, compare Reverse with Controlled in 1,200 paired games. Change only the home breakout within each pair. Pair indices 600 to 1799 use seeds 1 + 17 times the index, separate from the initial 600 exploratory pairs.

| Opponent | Home own-zone giveaways | Home shots | Home win rate |
| --- | ---: | ---: | ---: |
| 1-2-2 | -0.131 � 0.070 | -0.144 � 0.292 | -0.7 � 2.0 percentage points |
| 2-1-2 | -0.253 � 0.066 | -0.700 � 0.277 | +0.2 � 1.9 percentage points |

Values are paired mean differences � one standard error. The lab reports differences above 2.5 standard errors in JSON. A giveaway counts where the puck changes hands inside the home blue line. Opponent takeaways are separate. The 2-1-2 results suggest a safety versus shot-volume tradeoff. Neither sample establishes a win-rate advantage or proves the effect differs by forecheck.

Run from the repository root with Node 24.

~~~sh
node scripts/effects.mjs 1200 6 --version=0.8.0 --from=600 --only=Reverse --raw=yes --out=docs/validation/reverse-default.json
node scripts/effects.mjs 1200 6 --version=0.8.0 --from=600 --only=Reverse --raw=yes --pressure --out=docs/validation/reverse-pressure.json
~~~
