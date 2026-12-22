import type { MatchPlayer } from '@/lib/news/match'

/**
 * A hand-written player table for the title tests: the offensive players the
 * golden titles name, the names that are shared or belong to a defender, and
 * teammates who must not be picked up by accident.
 */
const ROSTER: Record<string, string[]> = {
  ARI: ['Trey McBride', 'Jeremiyah Love', 'Carson Beck', 'Kedon Slovis', 'Tre Wallace'],
  ATL: ['Drake London', 'Bijan Robinson', 'Kyle Pitts Sr.', 'Andy Dalton', 'Jahan Dotson', 'Brian Robinson Jr.', 'Zachariah Branch'],
  BAL: ['Lamar Jackson', 'Zay Flowers', "Ja'Kobi Lane", 'Tyler Loop', 'Rashod Bateman'],
  BUF: ['Josh Allen', 'DJ Moore', 'Khalil Shakir', 'James Cook III'],
  CAR: ['Chuba Hubbard', 'Bryce Young', 'Tetairoa McMillan', 'Tommy Tremble'],
  CHI: ['Caleb Williams', 'Rome Odunze', 'Luther Burden III'],
  CIN: ["Ja'Marr Chase", 'Joe Burrow', 'Tee Higgins'],
  CLE: ['Harold Fannin Jr.', 'Quinshon Judkins', 'Shedeur Sanders', 'KC Concepcion'],
  DAL: ['Dak Prescott', 'CeeDee Lamb', 'George Pickens', 'Javonte Williams'],
  DEN: ['Bo Nix', 'Courtland Sutton', 'Troy Franklin', 'Adam Trautman'],
  DET: ['Jahmyr Gibbs', 'Jameson Williams', 'Amon-Ra St. Brown', 'Jared Goff'],
  GB: ['Jordan Love', 'Josh Jacobs', 'Christian Watson'],
  HOU: ['C.J. Stroud', 'Marvin Harrison Jr.', 'Brevin Jordan', 'Nico Collins'],
  IND: ['Jonathan Taylor', 'Anthony Richardson Sr.', 'Seth McGowan', 'Spencer Shrader'],
  JAX: ['Quinn Ewers', 'Jakobi Meyers', 'Bhayshul Tuten', 'Parker Washington', 'Trevor Lawrence'],
  KC: ['Patrick Mahomes', 'Travis Kelce', 'Kenneth Walker III', 'Emmett Johnson', 'Rashee Rice'],
  LAC: ['Justin Herbert', 'Ladd McConkey', 'Omarion Hampton'],
  LAR: ['Matthew Stafford', 'Blake Corum', 'Davante Adams', 'Puka Nacua', 'Jordan Whittington'],
  LV: ['Fernando Mendoza', 'Ashton Jeanty', 'Brock Bowers', 'Michael Mayer', 'Tre Tucker', 'Jack Bech'],
  MIA: ['Kaytron Allen', 'Jaylen Wright', 'Caleb Douglas'],
  MIN: ['Justin Jefferson', 'Jordan Addison', 'T.J. Hockenson', 'Kirk Cousins', 'Josh Oliver'],
  NE: ['Drake Maye', 'Tommy DeVito', 'Hunter Henry', 'Eli Raridon', 'Mike Williams'],
  NO: ['Chris Olave', 'Spencer Rattler', 'Travis Etienne Jr.', 'Alvin Kamara', 'Jordyn Tyson'],
  NYG: ['Malik Nabers', 'Cam Skattebo', 'Jaxson Dart'],
  NYJ: ['Geno Smith', 'Cade Klubnik', 'Mason Taylor', 'Garrett Wilson', 'Breece Hall', 'Mike Williams'],
  PHI: ['DeVonta Smith', 'Jalen Hurts', 'Joe Milton III', 'Dallas Goedert'],
  PIT: ['Mason Rudolph', 'DK Metcalf', 'Chris Boswell', 'Pat Freiermuth'],
  SEA: ['Sam Darnold', 'Cooper Kupp', 'Jaxon Smith-Njigba'],
  SF: ['Brock Purdy', 'Christian McCaffrey', 'Mike Evans', 'Kyle Juszczyk'],
  TB: ['Baker Mayfield', 'Ted Hurst III', 'Emeka Egbuka', 'Cade Otton', 'Sean Tucker'],
  TEN: ['Cam Ward', 'Tony Pollard', 'Carnell Tate', 'Gunnar Helm', 'Chimere Dike'],
  WAS: ['Jayden Daniels', 'Jacory Croskey-Merritt', 'John Bates'],
}

export const FIXTURE_PLAYERS: MatchPlayer[] = Object.entries(ROSTER).flatMap(([team, names]) =>
  names.map((full_name) => ({ id: `${team}:${full_name}`, full_name, team })),
)
