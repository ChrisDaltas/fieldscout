/** The literal-highlight rule on real titles from the 2026 season (tasks-highlights §3a). */
import { describe, expect, it } from 'vitest'

import { highlightKind, isLiteralHighlight } from './literal'

describe('a highlight video says so', () => {
  it.each([
    'Every Drew Allar Pass and Rush | Week 16 vs Panthers',
    "Panthers' best defensive plays from 5-INT game vs. Steelers | Week 16",
    'Justin Herbert Every Throw & Run | Week 16',
    'Every Touchdown of Week 15 | 2026 NFL Season',
    'Top 15 Plays of Week 15! | 2026 NFL Season',
    "Every Team's Best Play of Week 15 | 2026 NFL Season",
    'Best Play From EVERY Team In Week 1 | 2026 NFL Season',
    'Best Plays From Sunday! | 2026 NFL Season Week 15',
    'Seattle Seahawks vs Philadelphia Eagles Game Highlights | 2026 NFL Season Week 15',
    '2026 Week 13: Lions at Falcons | Highlights 🎥',
    'Full-game highlights: Broncos 20, Jaguars 13 | Week 2',
    "Andy Dalton's 309-yard, 3-TD game vs. Commanders | Week 15",
    "David Montgomery's 3-TD day | All Angles",
    "Best of Malik Nabers' 111-yard Game in Week 7 | New York Giants",
    'David Bailey Delivers MONSTER 3 Sack Game | Every Jets SACK vs Browns',
    'New England Patriots Game-Winning Drive at Kansas City Chiefs | 2026 NFL Week 15',
    'Final Game-Winning Drive | Bucs vs. Ravens',
    "Cade Klubnik's First NFL TD Drive (Every Snap)",
    "Geno Smith's 3-TD Masterclass | Every Big Throw vs Chargers",
    "Kyren Williams' Best Carries & Catches From 158-Yard Game vs. Broncos",
    "Christian McCaffrey's Best Plays from 2-TD, 117-Yard Game vs. Commanders | Week 6",
    'Tank Dell Goes for 105 Yards & 63-Yard TD vs. Chargers',
    'Omar Cooper Jr. Hits 100 Yards Again | Jets vs. Dolphins',
    'Tee Higgins Touchdown Catches vs ATL in Madrid, Spain',
    'THREE Brian Robinson TOUCHDOWNS on Monday Night Football | NFL',
    // Reels
    "Cam Ward's best plays from 2 TD game vs Colts | Week 15",
    'Top 5️⃣ Plays against the Bengals 🐈‍⬛ #nfl #carolinapanthers',
    'A 382-yard, 3 touchdown performance from Patrick Mahomes 😮‍💨',
    'Every Garrett Wilson Catch vs Browns 👏 #nyjets #nfl #jets #garrettwilson',
    'Highlights from Giants vs. 49ers #giants #nfl #highlights #gamehighlights',
  ])('%s', (title) => expect(isLiteralHighlight(title)).toBe(true))
})

describe('one play is a play', () => {
  it.each([
    "CALEB TO KALIF!! THAT'S SIX. 🐻💨",
    'Spencer Shrader 53-Yard Game Winning Field Goal Against Texans',
    '43-yard TD! Goedert breaks free from Commanders\' defense for key score',
    'MENDOZA ALL THE WAY TO THE HOUSE',
    'Texans score after huge Nico Collins catch!',
    "Nothing's stopping Tyler Allgeier on his way to the endzone!!",
    '“You know I caught that, right?” | Every Angle of Broncos Safety Devon Key’s bizarre interception',
    'EVERY ANGLE of Skattebo\'s ANGRY TD run 😤',
    'Josh Allen DEEP to DJ Moore',
    'TMAC ONE-HANDED TD! 😳',
    'Ollie Gordon II in the end zone, powered by Kadyn Proctor 😤 📺:NFL on CBS',
    'Booker with the fumble recovery 👏 #highlights',
  ])('%s', (title) => expect(highlightKind(title)).toBe('play'))
})

describe('talk, shows and the ends of broadcasts are neither', () => {
  it.each([
    'INSANE TREY MCBRIDE CATCH 👀 | AZ Cardinals',
    'Did You Catch This Trick Play 👀 | AZ Cardinals',
    'Khalil Shakir After Comeback Victory Versus Broncos',
    "WHO'S RUINING CHRISTMAS?! Bills vs Broncos Week 16 CRAZY Ending",
    'Ravens VS Panthers down to the wire ending',
    'Texans vs Commanders Week 14 Overtime Finish!',
    'Brown on Pick-Six, Defensive Takeaways, Energy in Mexico City',
    'Vernon Broughton on 1st Career Sack | New Orleans Saints',
    "Analyzing Trevor Lawrence's 4-TD Game in Week 1 | Jacksonville Jaguars",
    'Corgi Races Highlights | Baltimore Ravens',
    'KC is a steak connoisseur | Cleveland Browns | Pick Six',
    'Packers High School Top Plays of the Month | September 2026',
    'Memorable Moments: Brett Favre throws five touchdowns to beat Panthers',
    'Top Sack Leaders Through Week 9',
    'Texans Celebrate C.J. Stroud’s 5-TD Day & 8-Sack Performance',
    'Wishing you a speedy recovery, De’Von Achane ❤️‍🩹',
    'wishing Lamar Jackson a speedy recovery 🙏',
    'Watch Ashton Jeanty compete on NFL Race to the End Zone powered by Verizon!',
    'New Players. New Challenges. NFL Race to the End Zone Powered by Verizon is Back!',
    'Catch Cowboys Christmas Extravaganza powered by @reliantenergy December 11th, 12th, 18th, & 19th!',
    'Brooke Kirchhofer catches up with Big Sean #DetroitLions #NFL #shorts #NEvsDET | 📺 FOX',
    'Taylor Swift is a proud wife after Travis Kelce’s td ❤️',
    'We gave TD a Sony RX10 V for a game 📸',
    'Making every carry count 😤 #rams #shorts #nfl',
  ])('%s', (title) => expect(highlightKind(title)).toBe('talk'))
})

it.each([
  'OKAY MALACHI FIELDS 👏 #shorts #nfl #nygiants #giants #gameday #highlights',
  'Route artist. 🎨 📺: Download the Seahawks app to watch more highlights',
  'JSN is inevitable',
  'San Francisco 49ers vs. Los Angeles Chargers | Week 15',
])('a title that says neither, whatever its tags: %s', (title) => expect(highlightKind(title)).toBe('unclear'))
