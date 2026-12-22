from simlab import *
from datetime import timedelta

def verify(old,new):
    a,b = [adapter.read(p) for p in (old,new)]
    if a.controlledTeam != b.controlledTeam or b.overview.simulationDate != a.overview.simulationDate+timedelta(days=1):
        raise ValueError("Club or date mismatch")
    def schedule(v):
        return {(g.day,g.teams):g.result for g in v.overview.season.games}
    x,y = schedule(a),schedule(b)
    if not x or x.keys()!=y.keys() or any((r and r!=y[k]) or (k[0]<b.overview.simulationDate and not y[k]) for k,r in x.items()):
        raise ValueError("Schedule mismatch")
    print(b.overview.simulationDate,sum(bool(y[k]) and not x[k] for k in x))

if __name__=="__main__":
    verify(*map(Path,sys.argv[1:]))
