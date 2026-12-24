"""Normalize the editor's position-specific player fields."""
from datetime import date
from pydantic import BaseModel
from nhl27_fields import FIELD_MAP

COUNTRIES = {0:"Canada",14:"United States",66:"Denmark",67:"Finland",68:"Norway",69:"Sweden",
 70:"Belarus",71:"Estonia",72:"Kazakhstan",74:"Latvia",75:"Lithuania",76:"Russia",
 77:"Ukraine",78:"Austria",79:"Belgium",81:"Croatia",82:"Czechia",83:"Great Britain",
 84:"France",85:"Germany",86:"Hungary",87:"Italy",89:"Netherlands",91:"Poland",95:"Slovakia",
 96:"Slovenia",97:"Switzerland",98:"Australia",103:"China",109:"Japan",118:"South Korea"}
GOALIE = dict(deking="Glove low",durability="Glove high",slap_shot_accuracy="Stick low",
 shot_blocking="Stick high",acceleration="Five hole",speed="Speed",agility="Agility",
 faceoffs="Poke check",endurance="Endurance",balance="Breakaways",offensive_awareness="Rebound control",
 puck_control="Recovery",poise="Poise",passing="Passing",fighting_skill="Angles",
 hand_eye="Puck play frequency",aggressiveness="Aggressiveness",defensive_awareness="Durability",
 slap_shot_power="Vision")
POSITIONS = ["C","LW","RW","LD","RD","G"]
POTENTIAL = {
 "G":["Other AHL","AHL extra","AHL backup","AHL fringe","AHL starter","Backup","Fringe starter","Starter"],
 "D":["Other AHL","7th AHL D","Top 6 AHL D","Top 4 AHL D","Top 2 AHL D","7th D","Top 6 D","Top 4 D"],
 "F":["Other AHL","Extra AHL F","4th line AHL","Bottom 6 AHL F","Top 6 AHL F","Bottom 6 F","Top 9 F","Top 6 F"]}
STYLES={1:"Defensive D",2:"Offensive D",3:"Enforcer D",4:"Two-way D",5:"Grinder",6:"Playmaker",
        7:"Sniper",8:"Power forward",9:"Two-way forward",10:"Enforcer"}

class Bio(BaseModel):
    birth:date|None
    nationality:str|None
    style:str|None
    hand:str|None
    height:str|None
    weight:str|None
    secondary:str|None
    potential:str|None
    overall:int|None
    number:int|None
    draft:str|None
    attributes:dict[str,int]

def profile(doc,offset,field):
    group=doc.position(offset)
    role="G" if group==4 else "D" if group==3 else "F"
    potential=field("potential")
    levels=POTENTIAL[role]+["Elite","Franchise"]
    try:
        birth=date(field("birth_year"),field("birth_month"),field("birth_day"))
    except ValueError:
        birth=None
    attributes={}
    for key in FIELD_MAP:
        if not key.startswith("active_") or key=="active_overall" or not doc.field_enabled(offset,key):
            continue
        name=key[7:]
        label=GOALIE.get(name) if group==4 else name.replace("_"," ").capitalize()
        value=field(key)
        if label and 0<value<=99:
            attributes[label]=value
    overall=field("active_overall")
    secondary=field("secondary_position")
    year,rnd,pick=map(field,("draft_year","draft_round","draft_pick"))
    number=doc.roster_number(offset)
    styles={0:"Stand-up",1:"Hybrid",2:"Butterfly"} if group==4 else STYLES
    return Bio(birth=birth,nationality=COUNTRIES.get(field("nationality")),
        height=FIELD_MAP["height"].choices.get(field("height")),
        weight=FIELD_MAP["weight"].choices.get(field("weight")),
        hand={0:"Left",1:"Right"}.get(field("shoots")),style=styles.get(field("player_type")),
        secondary=POSITIONS[secondary] if secondary<len(POSITIONS) else None,
        overall=overall if 0<overall<=99 else None,number=number if 0<number<=99 else None,
        potential=levels[potential-1] if 1<=potential<=10 else None,
        draft=f"{year} · Round {rnd} · Pick {pick}" if 1963<=year<2200 and 1<=rnd<=12 and 1<=pick<400 else None,
        attributes=attributes)

