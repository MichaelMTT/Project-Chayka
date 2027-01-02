import { finnishU20, finnishClubs } from "./finnishU20.mts";
import { czechELJ, czechClubs } from "./czechELJ.mts";
import { swedenU20, swedenTeams } from "./swedenU20.mts";
import { plain } from "./art.mts";
import type { BackgroundClub, BackgroundLeague } from "./backgroundIndex.mts";

// 2026–27 regular competition identities checked against the directories in
// docs/validation/league-sources.md. Keys on the left are local folder aliases.
const lists: Record<string, [string, string]> = {
  NCAA: [
    "NCAA",
    "Quinnipiac|Michigan|Dartmouth|Providence|Merrimack|Wisconsin|Western Mich.|Boston College|Denver|Augustana (SD)|Boston U.|Minn. Duluth|Northeastern|North Dakota|Arizona St.|Bowling Green|Omaha|Union (NY)|Colorado Col.|Lindenwood|Yale|Miami (OH)|Ohio St.|Michigan St.|Minnesota|LIU|Army West Point|Cornell|Notre Dame|Sacred Heart|UConn|Clarkson|Bentley|Niagara|Lake Superior St.|New Hampshire|Harvard|Robert Morris|Canisius|Colgate|Rensselaer|Alas. Anchorage|St. Lawrence|Penn St.|Bemidji St.|St. Thomas (MN)|Michigan Tech|Massachusetts|Minnesota St.|RIT|UMass Lowell|Princeton|Holy Cross|Alas. Fairbanks|Air Force|Maine|Vermont|Stonehill|Northern Mich.|St. Cloud St.|Ferris St.|Brown",
  ],
  OHL: [
    "OHL",
    "Barrie Colts|Erie Otters|Flint Firebirds|Guelph Storm|Brantford Bulldogs|Kingston Frontenacs|Kitchener Rangers|London Knights|Brampton Steelheads|Niagara IceDogs|North Bay Battalion|Oshawa Generals|Ottawa 67's|Owen Sound Attack|Peterborough Petes|Saginaw Spirit|Sarnia Sting|Sault Ste. Marie Greyhounds=Soo Greyhounds|Sudbury Wolves|Windsor Spitfires",
  ],
  WHL: [
    "WHL",
    "Brandon Wheat Kings|Calgary Hitmen|Edmonton Oil Kings|Everett Silvertips|Kamloops Blazers|Kelowna Rockets|Lethbridge Hurricanes|Medicine Hat Tigers|Moose Jaw Warriors|Portland Winterhawks|Prince Albert Raiders|Prince George Cougars|Red Deer Rebels|Regina Pats|Saskatoon Blades|Seattle Thunderbirds|Spokane Chiefs|Swift Current Broncos|Tri-City Americans|Vancouver Giants|Victoria Royals|Wenatchee Wild|Penticton Vees",
  ],
  QMJHL: [
    "QMJHL",
    "Newfoundland Regiment|Baie-Comeau Drakkar|Blainville-Boisbriand Armada|Cape Breton Eagles|Charlottetown Islanders|Chicoutimi Saguenéens|Drummondville Voltigeurs|Gatineau Olympiques|Halifax Mooseheads|Moncton Wildcats|Québec Remparts|Rimouski Océanic|Rouyn-Noranda Huskies|Saint John Sea Dogs|Shawinigan Cataractes|Sherbrooke Phoenix|Val-d'Or Foreurs|Victoriaville Tigres",
  ],
  Liiga: [
    "SMLIIGA",
    "Jokerit Helsinki=Jokerit|Porin Ässät=Ässät|Helsingin IFK=HIFK|HPK Hämeenlinna=HPK|Tampereen Ilves=Ilves|Mikkelin Jukurit=Jukurit|JYP Jyväskylä=JYP|KalPa Kuopio=KalPa|Oulun Kärpät=Kärpät|KooKoo Kouvala=KooKoo|Rauman Lukko=Lukko|Pelicans Lahti=Pelicans|SaiPa Lappeenranta=SaiPa|Vaasan Sport=Sport|Tampereen Tappara=Tappara|TPS Turku=TPS|Kiekko-Espoo",
  ],
  "Extraliga ledniho hokeje": [
    "TXT_LEAGUE_O2_EXTRALIGA",
    "HC Kometa Brno|CEZ Motor Ceske Budejovice=BANES Motor České Budějovice|HC Energie Karlovy Vary|Rytíři Kladno|Bilí Tygři Liberec=Bílí Tygři Liberec|HC VERVA Litvinov=HC Litvínov|BK Mladá Boleslav|Mountfield HK|HC Olomouc|HC Dynamo Pardubice|HC SKODA Plzeň=HC Škoda Plzeň|HC Sparta Praha|HC Oceláři Třinec|HC Vítkovice Ridera",
  ],
  USHL: [
    "USHL",
    "Cedar Rapids RoughRiders|Chicago Steel|Dubuque Fighting Saints|Green Bay Gamblers|Madison Capitols|Muskegon Lumberjacks|USA Hockey NTDP|Youngstown Phantoms|Des Moines Buccaneers|Fargo Force|Lincoln Stars|Omaha Lancers|Sioux City Musketeers|Sioux Falls Stampede|Tri-City Storm|Waterloo Black Hawks",
  ],
  ECHL: [
    "TXT_ECHL",
    "Adirondack Thunder|Allen Americans|Atlanta Gladiators|Bloomington Bison|Cincinnati Cyclones|Florida Everblades|Fort Wayne Komets|Greensboro Gargoyles|Greenville Swamp Rabbits|Idaho Steelheads|Indy Fuel|Jacksonville Icemen|Kalamazoo Wings|Kansas City Mavericks|Maine Mariners|New Mexico Goatheads|Norfolk Admirals|Orlando Solar Bears|Rapid City Rush|Reading Royals|Savannah Ghost Pirates|South Carolina Stingrays|Tahoe Knight Monsters|Toledo Walleye|Trenton Ironhawks|Trois-Rivières Lions|Tulsa Oilers|Wheeling Nailers|Wichita Thunder|Worcester Railers",
  ],
  [finnishU20]: ["U20 SM", finnishClubs.join("|")],
  [czechELJ]: ["ELJ", czechClubs.join("|")],
  [swedenU20]: ["U20 Nationell", swedenTeams],
  SHL: [
    "elitserien",
    "Färjestad BK|Skellefteå AIK|Frölunda HC|Orebro Hockey=Örebro HK|Brynäs IF|Malmӧ Redhawks=IF Malmö Redhawks|Luleå Hockey=Luleå HF|Rögle BK|Djurgården Hockey=Djurgårdens IF|Växjö Lakers=Växjö Lakers HC|Timrå IK|IF Björklöven|HV71|Linköping HC",
  ],
  DEL: [
    "TXT_LEAGUE_DEL",
    "Augsburger Panther|Eisbären Berlin|Fischtown Pinguins=Pinguins Bremerhaven|Lowen Frankfurt=Löwen Frankfurt|ERC Ingolstadt|Iserlohn Roosters|Kölner Haie|Krefeld Pinguine|Adler Mannheim|EHC München=EHC Red Bull München|Nürnberg Ice Tigers|Schwenninger Wild Wings|Straubing Tigers|Grizzly Adams Wolfsburg=Grizzlys Wolfsburg",
  ],
  "National League": [
    "TXT_LEAGUE_SWISS_LEAGUE",
    "ZSC Lions|EV Zug|SC Bern|HC Ambri-Piotta|SCL Tigers|Genève-Servette HC|HC Ajoie|HC Lugano|HC Lausanne=Lausanne HC|HC Fribourg-Gottéron=Fribourg-Gottéron|Rapperswil-Jona Lakers=SC Rapperswil-Jona Lakers|HC Davos|Kloten Flyers=EHC Kloten|EHC Biel=EHC Biel-Bienne",
  ],
  "ICE Hockey League": [
    "TXT_LEAGUE_EBEL",
    "HC Bolzano Sudtirol Alpheria=HCB Südtirol Alperia|HC Falkensteiner Pustertal Wolfe=HC Falkensteiner Pustertal|Black Wings Linz=Steinbach Black Wings Linz|Olimpija Ljubljana|Graz 99ers=Moser Medical Graz99ers|EC-KAC|Red Bull Salzburg=EC Red Bull Salzburg|FTC Telecom Budapest=FTC-Telekom|Vienna Capitals|EC iDM Wärmepumpen VSV|Hockey Club Milano=Milano HC|Hydro Fehervar AV 19|HC TWK Innsbruck=HC TIWAG Innsbruck - Die Haie|Pioneers Vorarlberg",
  ],
  HockeyAllsvenskan: [
    "Allsvenskan",
    "IK Oskarshamn|Kalmar HC=Kalmar|Leksands IF=Leksand|Södertälje SK=Södertälje|AIK|MODO Hockey=MoDo|Mora IK=Mora|BIK Karlskoga|Ostersunds IK=Östersund|Almtuna IS=Almtuna|Vik Vasteras HK=Västerås|Nybro Vikings IF=Nybro Vikings|Vimmerby Hockey=Vimmerby|Visby/Roma HK=Visby Roma",
  ],
  PWHL: [
    "TXT_PWHL",
    "PWHL San Jose=San Jose Sea Lions|Ottawa Charge|Seattle Torrent|Boston Fleet|PWHL Hamilton=Hamilton Havoc|Montreal Victoire|New York Sirens|Toronto Sceptres|PWHL Detroit=Detroit Clutch|Minnesota Frost|Vancouver Goldeneyes|PWHL Las Vegas=Vegas Vanguards",
  ],
  Mestis: ["Mestis", "Hermes|IPK|Ketterä|KeuPa HT|JoKP|K-Vantaa|Pyry|RoKi|TUTO Hockey"],
};
export const clubNames = (name: string) =>
  lists[name][1].split("|").map((x) => x.split("=").at(-1)!);
export const partialDirectory = (name: string) =>
  name === "USHL" || name === "Mestis" || name === "QMJHL";
export const missingLeagueId = (name: string) => "missing:" + name;
export const fallbackClubs = (name: string): BackgroundClub[] =>
  clubNames(name).map((club, i) => ({
    id: missingLeagueId(name) + "/" + i,
    name: club,
    players: [],
  }));
export const markKey = (name: string) => (lists[name]?.[0] ?? name).toUpperCase();
export function verifiedName(league: string, club: string) {
  for (const entry of lists[league]?.[1]?.split("|") ?? []) {
    const [alias, name = alias] = entry.split("=");
    if (plain(club) === plain(alias) || plain(club) === plain(name)) return name;
  }
}
export const missingLeagues = (leagues: BackgroundLeague[]) =>
  Object.keys(lists).filter((name) => !leagues.some((w) => w.name === name));
export function verifiedClubs(w: BackgroundLeague): BackgroundClub[] {
  const clubs = w.clubs.flatMap((c) => {
    const name = verifiedName(w.name, c.name);
    return name ? [{ ...c, name, localName: c.name }] : [];
  });
  return clubs.filter((c) => clubs.filter((t) => t.name === c.name).length === 1);
}
export function verifiedLeagues(leagues: BackgroundLeague[]): BackgroundLeague[] {
  return leagues.flatMap((w) => {
    const clubs = verifiedClubs(w);
    if (!clubs.length) return [];
    if (clubs.length === clubNames(w.name).length) return [{ ...w, clubs }];
    if (!partialDirectory(w.name)) return [];
    // A partial source previously used the built-in fallback. Keep its saved
    // league selection, fixture keys and depth identities when adding local rows.
    return [
      {
        ...w,
        id: missingLeagueId(w.name),
        partial: true,
        clubs: fallbackClubs(w.name).map((fallback) => {
          const local = clubs.find((c) => c.name === fallback.name);
          return local ? { ...local, id: fallback.id, localId: local.id } : fallback;
        }),
      },
    ];
  });
}
