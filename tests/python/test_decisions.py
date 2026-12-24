from datetime import date
import struct

import pytest

from adapter import stat_values
from events import Record, Result, _break_tie, standings
from nhl27_stats import StatLine, _goalie
from season import Game


@pytest.mark.parametrize("gp,rw,otw,sow,l,otl,sol,expected", [
    (9, 1, 0, 2, 2, 0, 1, (3, 2, 1)),  # Anaheim, three no-decisions
    (3, 2, 0, 0, 1, 0, 0, (2, 1, 0)),
    (13, 7, 0, 0, 5, 1, 0, (7, 5, 1)),  # Detroit
    (3, 1, 0, 0, 2, 0, 0, (1, 2, 0)),
    (13, 5, 1, 1, 6, 0, 0, (7, 6, 0)),  # Utah
    (3, 1, 0, 0, 1, 0, 0, (1, 1, 0)),
    (1, 0, 0, 0, 0, 0, 0, (0, 0, 0)),
    (1, 1, 1, 0, 0, 0, 0, (None, None, None)),
])
def test_goalie_decisions(gp, rw, otw, sow, l, otl, sol, expected):
    raw = bytearray(48)
    raw[39], raw[42], raw[46] = gp, l, rw
    for offset, value in [(20, sol), (22, otw), (30, otl), (34, sow)]:
        struct.pack_into("<H", raw, offset, value)
    line = StatLine(1, 0, 2026, 0, 0, True, _goalie(raw), at=4)
    for kind in (0, 9):
        line.game_type = kind
        values = stat_values(line, b"test" + raw)
        assert (values["wins"], values["losses"], values["otl"]) == expected
    line.game_type = 4
    assert stat_values(line, b"")["wins"] is None


def game(day, a, b, x, y, finish="REG", pre=False):
    return Game(day=date(2026, 10, day), teams=(a, b), preseason=pre,
                result=Result(home=x, away=y, finish=finish))


def order(teams, games):
    return [r.team for r in _break_tie([Record(team=t) for t in teams], games)]


def test_odd_game_is_earliest_at_extra_venue_only():
    games = [game(3, 1, 2, 0, 1), game(1, 2, 1, 1, 0),
             game(2, 1, 2, 9, 0), game(4, 1, 2, 5, 0, pre=True)]
    assert order([1, 2], games) == [2, 1]


def test_multi_club_uses_share_of_available_points():
    games = [game(1, 1, 2, 2, 0), game(2, 2, 1, 2, 1, "OT"),
             game(3, 2, 3, 2, 0), game(4, 3, 2, 1, 2)]
    # 1 has 3/4 points, 2 has 6/8. Differential breaks the equal percentage.
    assert order([1, 2, 3], games) == [2, 1, 3]
    games[3] = game(4, 3, 2, 2, 1, "OT")
    assert order([1, 2, 3], games) == [1, 2, 3]


def test_regular_season_goal_difference_then_goals_then_stable_id():
    games = [game(1, 1, 3, 2, 1), game(2, 2, 4, 5, 2)]
    assert [r.team for r in standings(games, games[-1].day)][:2] == [2, 1]
    assert order([1, 2], [games[0], game(2, 2, 4, 4, 3)]) == [2, 1]
    assert order([2, 1], []) == [1, 2]
    assert order([1, 2], [game(2, 2, 4, 2, 1, "SO")]) == [2, 1]
