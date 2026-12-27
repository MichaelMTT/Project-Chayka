# X-Factor and potential legend

> Reference about EA's NHL 27, kept for imports. These are not Chayka's rules. Those are in [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md#abilities).

NHL 27, content 01.003.001. Names, categories and labels come from the game's own data. Effects were read from the in-game X-Factor Glossary on December 24, 2026.

## X-Factors

Each player has three slots. A slot holds one ability ID and one tier. An empty slot is ID `FFFFFFFF` with tier 0. The editor allows each ability once per player.

| Tier | Name | Badge |
|---|---|---|
| 1 | Specialist | Bronze |
| 2 | All-Star | Blue |
| 3 | Elite | Red |

### Skating/Strength

| ID | Ability | Effect | Specialist | All-Star | Elite |
|---|---|---|---|---|---|
| 0 | **Wheels** | Speed | +3% (0.5 s) | +3% (1 s) | +3% (2 s) |
|  |  | Acceleration | +3% (0.5 s) | +5% (1 s) | +8% (2 s) |
| 1 | **Elite Edges** | Speed | +3% | +5% | +10% |
|  |  | Acceleration | +10% | +15% | +25% |
|  |  | Agility | +15% | +30% | +50% |
| 2 | **Second Wind** | Energy recovered | +35% | +50% | +80% |
| 24 | **No Contest** | Strength | +20% | +50% | +90% |
|  |  | Speed | +10% (0.27 s) | +20% (0.4 s) | +30% (0.53 s) |
|  |  | Acceleration | +5% (0.27 s) | +10% (0.4 s) | +20% (0.53 s) |
| 25 | **Warrior** | Less stamina drain | +35% | +75% | +100% |
|  |  | Get-up speed | +20% | +40% | +60% |
|  |  | Hit resistance | +10% | +30% | +50% |

### Shooting/Passing

| ID | Ability | Effect | Specialist | All-Star | Elite |
|---|---|---|---|---|---|
| 3 | **Rocket** | Slap shot power | +3% | +8% | +15% |
|  |  | Slap shot accuracy | +5% | +15% | +25% |
| 4 | **Quick Release** | Goalie reaction | −5% | −15% | −50% |
| 5 | **One T** | Shot power | +3% | +8% | +15% |
|  |  | Shot accuracy | +5% | +15% | +25% |
| 6 | **Pressure+** | Pressure | +5% | +15% | +25% |
| 7 | **Backhand Beauty** | Backhand power | +20% | +60% | +100% |
|  |  | Backhand accuracy | +20% | +60% | +100% |
| 8 | **Send It** | Acceleration | +10% (1 s) | +20% (2 s) | +30% (3 s) |
| 9 | **Tape to Tape** | Pass power | +10% | +30% | +50% |
|  |  | Pass accuracy | +10% | +30% | +50% |

### Puck Skills

| ID | Ability | Effect | Specialist | All-Star | Elite |
|---|---|---|---|---|---|
| 11 | **Ankle Breaker** | Speed | +10% (0.33 s) | +10% (1 s) | +10% (1.67 s) |
|  |  | Acceleration | +10% (0.33 s) | +10% (1 s) | +10% (1.67 s) |
|  |  | Toe drag speed | +10% | +50% | +90% |
| 12 | **Big Rig** | Strength | +15% | +35% | +55% |
|  |  | Balance | +5% | +15% | +25% |
|  |  | Shot accuracy | +5% | +15% | +25% |
|  |  | Shot power | +5% | +15% | +25% |
| 13 | **Unstoppable** | Reverse hit power | +20% | +60% | +100% |
|  |  | Strength | +10% | +30% | +55% |
|  |  | Push check resistance | +20% | +60% | +100% |
| 15 | **Big Tipper** | Goalie reaction | −15% | −35% | −75% |
|  |  | Deflection accuracy | +25% | +65% | +100% |
| 16 | **Quick Draw** | Faceoff pass power | +10% | +30% | +50% |
|  |  | Faceoff pass accuracy | +10% | +30% | +50% |
| 17 | **Born Leader** | Team energy | +2% | +6% | +10% |

### Body/Stick Checking

| ID | Ability | Effect | Specialist | All-Star | Elite |
|---|---|---|---|---|---|
| 18 | **Truculence** | Body check power | +20% | +60% | +100% |
|  |  | Opponent stamina | −5% | −15% | −25% |
|  |  | Opponent speed | −10% (1 s) | −20% (3 s) | −30% (5 s) |
|  |  | Opponent acceleration | −10% (1 s) | −20% (3 s) | −30% (5 s) |
| 19 | **Spark Plug** | Pressure | +5% | +15% | +25% |
|  |  | Speed | +15% (3 s) | +15% (4 s) | +15% (5 s) |
|  |  | Acceleration | +5% (3 s) | +5% (4 s) | +5% (5 s) |
|  |  | Agility | +5% (3 s) | +5% (4 s) | +5% (5 s) |
| 21 | **Hipster** | Hip check power | +20% | +60% | +100% |
|  |  | Opponent stamina | −5% | −15% | −25% |
|  |  | Opponent speed | −10% (1 s) | −20% (3 s) | −30% (5 s) |
|  |  | Opponent acceleration | −10% (1 s) | −20% (3 s) | −30% (5 s) |
| 22 | **Stick 'Em Up** | Poke accuracy | +5% | +15% | +25% |
|  |  | Poke check recovery | +5% | +15% | +25% |
|  |  | Stick speed | +5% | +15% | +25% |
| 23 | **Quick Pick** | Pickup ability | +60% | +60% | +60% |
|  |  | Reaction time | +30% | +50% | +70% |

### Goaltending (goalies only)

| ID | Ability | Effect | Specialist | All-Star | Elite |
|---|---|---|---|---|---|
| 26 | **Post to Post** | Speed | +10% | +15% | +20% |
|  |  | Save accuracy | +10% | +25% | +75% |
|  |  | Reaction time | +10% | +25% | +75% |
| 27 | **Sponge** | Controlled save ability | +15% | +35% | +75% |
|  |  | Cover speed | +5% | +15% | +30% |
| 28 | **Dialed In** | Save ability per save | +2% | +4% | +6% |
|  |  | Reaction time per save | +2% | +4% | +6% |
| 29 | **Show Stopper** | Save ability | +10% | +25% | +75% |
|  |  | Reaction time | +10% | +25% | +75% |
| 30 | **Recharge** | Energy drain, shots | −15% | −35% | −75% |
|  |  | Energy drain, pressure | −5% | −15% | −50% |
|  |  | Energy recovery | +2% | +4% | +6% |

### Not editable

The game marks 10 Third Eye, 14 Magnetic and 20 Jacked Up as unused. They have no tiers, and the in-game glossary does not list them. The editor keeps one if a player already has it but does not offer it.

## Potential

The label depends on position. The save stores 10 minus the level.

| Level | Forward | Defenseman | Goalie |
|---|---|---|---|
| 10 | Franchise | Franchise | Franchise |
| 9 | Elite | Elite | Elite |
| 8 | Top 6 F | Top 4 D | Starter |
| 7 | Top 9 F | Top 6 D | Fringe Starter |
| 6 | Bottom 6 F | 7th D | Backup |
| 5 | AHL Top 6 F | AHL Top 2 D | AHL Starter |
| 4 | AHL Bottom 6 F | AHL Top 4 D | AHL Fringe G |
| 3 | AHL 4th Line F | AHL Top 6 D | AHL Backup |
| 2 | AHL Extra F | AHL 7th D | AHL Extra G |
| 1 | AHL Other FWD | AHL Other D | AHL Other G |

### Potential accuracy

The game calls this likelihood: how likely a player is to reach their potential.

| Stored value | Shown in game |
|---|---|
| 0 | HIGH |
| 1, 2, 3 | MED |
| 4, 5 | LOW |

EXACT is not a stored value. In the lists checked, every player aged 27 or older showed EXACT with a label that did not always match the stored potential. Claude Giroux, 38 and 85 overall, stored Elite and showed Top 6 F. Players aged 25 or younger showed their stored potential.

## What was tested

- One export on a disposable copy wrote all 28 abilities at all three tiers (84 combinations), all 10 potential levels for each position group (30) and all six accuracy values for each group (18). Every value read back exactly and no other player changed.
- That save loaded in an isolated game. Player cards showed all 28 abilities, covering 72 of the 84 combinations. Twelve of the 30 edited potential levels were checked on roster lists and matched.
- Accuracy value 5 was not seen on a card. LOW comes from the earlier field map.
- Not tested: whether edits survive saving from the game or advancing days, and whether X-Factors change simulated results.
