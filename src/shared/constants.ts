// Every game constant lives here (openspec config: game constants are defined once in the shared
// module). Times are in milliseconds, distances in meters, angles in degrees unless named *Rad.

/** Wire protocol version; changes whenever messages, the shared movement or the maps change. */
export const PROTOCOL_VERSION = 20;

export const ROOM = {
  codeLength: 4,
  /** 24 letters: A-Z without the easily confused I and O. */
  codeAlphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  maxPlayers: 10,
  minPlayersToStart: 2,
  recommendedPlayers: 4,
  nameMaxLength: 16,
  hostTicketMs: 2 * 60_000,
  graceMs: 30_000,
  emptyRoomExpiryMs: 10 * 60_000,
  createRetries: 5,
} as const;

/** Fixed colour palette. Index is the colour id. */
export const PALETTE = [
  0xe6194b, 0x3cb44b, 0xffe119, 0x4363d8, 0xf58231, 0x911eb4, 0x42d4f4, 0xf032e6, 0xbfef45, 0xfabed4, 0x9a6324, 0xffffff,
] as const;

/** A body: a vertical cylinder of `radius` from the feet up to `height` (no crouch). */
export interface BodyDims {
  radius: number;
  height: number;
}

export const BODY = {
  mouse: { radius: 0.16, height: 0.36 } satisfies BodyDims,
  cat: { radius: 0.25, height: 1.0 } satisfies BodyDims,
  ghostRadius: 0.2,
  /** A caught mouse rises this much as a ghost, m. */
  ghostRise: 0.4,
} as const;

export const MOVE = {
  /** Fixed simulation step of the shared movement, s (60 Hz). */
  dt: 1 / 60,
  mouseSpeed: 3.0,
  /** A mouse carrying cheese: 75% speed, no jumping (spec cheese-heist). */
  carrierSpeed: 2.25,
  catSpeed: 3.4,
  gravity: 15,
  /** Jump take-off speed, m/s: about 0.7 m of rise. */
  jumpSpeed: 4.6,
  /** The highest ledge a walking body steps onto without jumping. */
  stepUp: 0.12,
  ghostSpeed: 6.0,
  /** Server sanity check: movement credit after standing still, and slack per update. */
  maxCreditMs: 500,
  tolerance: 0.3,
  maxFallSpeed: 20,
  /** Client upload cap. */
  uploadIntervalMs: 100,
  /** Highest rise above the last ground a jump can reach, with slack (0.705 m in theory). */
  maxRise: 0.8,
} as const;

export const ROUND = {
  /** The cat waits and the mice hide, in every house. */
  hidingMs: 15_000,
  /** The next round starts by itself this long after the last one: for one person alone with bots, and with friends. */
  resultsAloneMs: 6_000,
  resultsFriendsMs: 15_000,
  /** A short and a long seeking time are so many times the usual one (room settings). */
  seekTimes: { short: 0.75, long: 1.5 },
  /** A round waits at most this long for players who are still loading its map. */
  loadWaitMs: 10_000,
  /** One person alone with bots keeps nobody waiting: the start waits this long, also for a phone that is still held upright. */
  loadWaitAloneMs: 120_000,
  snapshotIntervalMs: 100,
  /** Positions are written to storage this often during a round (cold restart recovery). */
  checkpointMs: 5_000,
  checkpointMaxAgeMs: 15_000,
} as const;

/** Seeking length for the players in the round: 100 s for 2-3, 110 s for 4, rising evenly to 210 s for 10. */
export function seekingMsFor(playersInRound: number): number {
  const n = Math.max(2, Math.min(10, Math.floor(playersInRound)));
  if (n <= 3) return 100_000;
  return Math.round(110_000 + ((n - 4) * 100_000) / 6);
}

export const SCORE = {
  /** Survival: 1 point per full sixth of the seeking phase. */
  survivalSixths: 6,
  survivalBonus: 2,
  perCatch: 3,
  allCaughtBonus: 2,
  /** A delivered piece of cheese: for the mouse that brought it, and for every other mouse in play. */
  courier: 3,
  cheeseTeam: 1,
  /** For the cat, per mouse caught with cheese. */
  recovery: 1,
  /** For the mouse that opened the cage, however many were in it. */
  rescue: 2,
} as const;

/** The last stretch of seeking (spec finale). */
export const FINALE = {
  /** It lasts this long, or `shortMs` where seeking is shorter than `shortBelowMs`. */
  ms: 30_000,
  shortMs: 20_000,
  shortBelowMs: 120_000,
  /** The cat runs this many times as fast. */
  catSpeed: 1.15,
  /** A piece delivered in it is worth this many times its coins; the points stay the same. */
  coins: 2,
} as const;

/** What the shop sells (spec room-economy). */
export const ITEM_KINDS = ["mousetrap", "popper", "netgun", "spare"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Coins and the shop (spec room-economy). */
export const ECONOMY = {
  /** The most a wallet holds; points beyond that count for the score only. */
  walletCap: 15,
  /** For everyone who took part in a round. */
  participation: 2,
  /** Price in coins, and how many one player can have for a round. */
  items: {
    mousetrap: { price: 4, limit: 2, role: "seeker" },
    popper: { price: 5, limit: 1, role: "seeker" },
    netgun: { price: 6, limit: 1, role: "seeker" },
    spare: { price: 3, limit: 1, role: "hider" },
  },
  /** The most the cat spends for one round. */
  seekerCap: 10,
  /** The leader pays this many times the price, rounded up. */
  leaderFactor: 1.5,
  /** Alone with bots, an open shop keeps the next round waiting at most until this long after the last one, ms. */
  openShopMs: 30_000,
  /** The one who had it open came back on a new connection: this long to say that it still is, ms. */
  shopBackMs: 2000,
  /** A trap lies this far in front of the cat, never this near a mouse hole; it reaches this far around, and this high, m. */
  trapForward: 0.6,
  trapHoleExclusion: 2,
  trapRadius: 0.25,
  trapHeight: 0.5,
  trapHoldMs: 4000,
  /** A popper flies this far at most and for this long, lies for its fuse and shows the mice around it for a moment. */
  popperRange: 10,
  popperFlightMs: 600,
  popperFuseMs: 1000,
  popperRadius: 5,
  revealMs: 1000,
} as const;

/** The cat's net gun (OpenSpec net-gun). */
export const NET_GUN = {
  shots: 2,
  /** The net flies straight, this far at most, m, at this speed, m/s: from the middle of a room a mouse can still step aside. */
  range: 8,
  speed: 10,
  /** Its radius when it is open, m, as it is drawn, how small it leaves the gun, and how long it takes to open, ms. */
  radius: 0.35,
  packed: 0.3,
  openMs: 160,
  /** The mouse cannot move for this long, ms. */
  holdMs: 3000,
  /** Between two shots, ms. */
  reloadMs: 1000,
} as const;

/** The cheese heist (spec cheese-heist). */
export const CHEESE = {
  pieces: 3,
  /** How far a mouse reaches for a piece, m, and how long it holds the control. */
  range: 0.7,
  holdMs: 1_000,
  /** A take the room could not finish by then is void. */
  takeExpiryMs: 1_500,
  /** Moving farther than this cancels a take, m. */
  stillness: 0.2,
  /** A dropped piece nobody touches goes back to its spot after this long. */
  returnMs: 20_000,
  /** A mouse caught this soon after dropping a piece still counts as caught with cheese. */
  dropGraceMs: 1_000,
  /** Delivery zone around a mouse hole, m (sideways and in height). */
  holeZone: 0.5,
  /** Crumbs a carrier leaves: one per this distance, m, and how long each lies. */
  crumbStep: 0.35,
  crumbMs: 8_000,
} as const;

/** The cage for caught mice (OpenSpec cage-rescue). */
export const CAGE = {
  /** How long a friend holds the control to open it, ms. */
  openMs: 4_000,
  /** Freed mice cannot be caught for this long. */
  safeMs: 2_000,
  /** A mouse may leave the cage as a ghost this long after it came in. */
  ghostAfterMs: 30_000,
  /** The control is held for this long to become a ghost: there is no way back, ms. */
  ghostHoldMs: 800,
  /** How far from its side a mouse can stand to open it, m, and in height. */
  range: 0.6,
  rangeUp: 0.5,
  /** What bodies run into: a square, and how high it is, m. */
  size: 1.0,
  height: 1.4,
  /** The model's cushions and the shelf in the middle: how high mice sit on them, and how far from the middle, m. */
  cushion: 0.145,
  shelf: 0.6,
  seatRing: 0.3,
  shelfRing: 0.17,
  /** Freed mice stand this far from its side, m. */
  exitGap: 0.08,
  /** No mouse starts a round nearer than this, m. */
  spawnDistance: 2.5,
} as const;

/** The mode Infection (OpenSpec infection-mode): a caught mouse turns into a cat, the last mouse wins. */
export const INFECTION = {
  /** So many players, bots too; with fewer a round is played as hide and seek. */
  minPlayers: 5,
  /** A mouse that has turned can neither move nor swing for this long, ms. */
  turnMs: 3_000,
  /** From then on it runs this many times as fast as the first cat. */
  newCatSpeed: 0.9,
  /** The hunt for the last mouse, ms at most: it ends with the time of the round if that comes first. */
  huntMs: 20_000,
  /** Points on top for the last mouse if it is still free after the hunt. */
  huntBonus: 3,
} as const;

/** The net (spec seeker-tagging). */
export const NET = {
  /** The hoop comes down on the line of sight of the cat, from its eye this far at most, m. */
  reach: 1.6,
  /** Its radius, m, as it is drawn: a mouse that far beside the middle of the view is still caught. */
  hoop: 0.17,
  /** The eye of the cat above its feet, m. */
  eye: 0.88,
  windUpMs: 150,
  swingMs: 250,
  missCooldownMs: 1_000,
  /** A swing is judged by the mice the cat had on its screen, but by none older than this, ms: enough for a delay of about 130 ms there and back. */
  rewindMs: 250,
  /** The room waits this long for where the cat looked when the hoop came down, ms. */
  aimWaitMs: 150,
} as const;

/** Switching off the light in an evening round (spec lights-out). */
export const LIGHTS = {
  /** A room stays dark this long after a mouse pulled its cord, */
  darkMs: 20_000,
  /** and its cord does nothing for this long after the light is back. */
  restMs: 15_000,
  /** The fuse box puts out the whole house for this long, once per round. */
  fuseMs: 15_000,
  /** How far from the cord a body can stand to pull it, m, over the floor and in height. */
  range: 0.9,
  rangeUp: 0.5,
  /** How far the cat sees mice in a dark room, by its lantern, m. The server sends none beyond it. */
  lantern: 3.5,
  /** A mouse it sees stays in sight this much farther, m, so that nobody comes and goes at the edge. */
  lanternEdge: 0.4,
  /** How far mice see in a dark room, m: only the picture. */
  mouseSight: 7,
} as const;

/** The cat's echo (spec echolocation). */
export const ECHO = {
  /** How far the wave spreads, m, through walls and floors, and how long it takes to get there. */
  radius: 12,
  waveMs: 1_200,
  /** The cat calls again this long after a call. */
  cooldownMs: 30_000,
  /** How long the cat sees what the wave reached, from then on: clear for `clearMs`, then it fades to nothing. */
  showMs: 3_000,
  clearMs: 1_000,
  /** A mouse in disguise shows as a blurred spot of this radius, m, */
  blur: 1,
  /** its middle at random this far off at most, over the floor and in height, m: the mouse is always inside the spot. */
  shift: 0.8,
  shiftUp: 0.3,
} as const;

/** Ghost pranks (spec ghost-spectators). */
export const PRANK = {
  /** How far from the ghost an object can be, m. */
  range: 2,
  /** How long a ghost waits after its prank, and everybody after anybody's. */
  ghostMs: 10_000,
  roomMs: 3_000,
  /** A wobble is the one of a disguise. It begins this long after the prank, so that it reaches every screen in time. */
  wobbleLeadMs: 300,
  /** An object that fell stands up again this long after it began to fall, and takes this long for it. */
  lieMs: 20_000,
  riseMs: 700,
  /** The lamps of a room go down once and come back within this time. */
  dimMs: 1_600,
} as const;

/** Objects a mouse can turn into (spec hider-disguise, allowed objects). */
export const PROP_KINDS = ["mug", "slipper", "cactus", "book", "jar"] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** Disguise (spec hider-disguise). */
export const DISGUISE = {
  /** Charges at the round start, and the most a mouse can hold. */
  charges: 1,
  rechargeMs: 60_000,
  maxMs: 45_000,
  /** How far away the copied object may be, m. */
  range: 3,
  /** Speed on the ground, as a part of the mouse's. */
  speedFactor: 0.4,
  /** Speed in the air, as a part of the mouse's: enough to steer a hop onto a chair or a shelf. */
  airFactor: 0.7,
  /** That speed counts from this high above (or below) the ground it left, m: a hop under a low shelf has none. */
  airFrom: 0.1,
  /** How fast an object turns on the spot, rad/s: half a turn in a second and a half. */
  turnSpeed: 2.1,
  /** A turn by one notch of the mouse wheel, rad (15°). */
  turnNotch: Math.PI / 12,
  /** A second request this soon after a change is refused. */
  changeMs: 300,
  /** The flaw: a wobble this long, once in every slot, at a random time of the slot's middle part. */
  wobbleMs: 150,
  wobbleSlotMs: 5_000,
  wobbleJitterMs: 1_000,
  wobbleTiltDeg: 9,
  /** How far the tail tip sticks out from under the object, m, and the furthest it can be made out. */
  tailLength: 0.09,
  tailSight: 3,
} as const;

/** How far the take-off and the landing of a jump are heard, m; a cat bot hears no farther than a person. */
export const HOP_SOUND = { jump: 5, land: 6 } as const;

export const BOTS = {
  maxBots: 9,
  /** Bots have names 1 to this, which the client has in its languages. */
  names: 12,
  defaultBots: 5,
  /** Bots that keep playing the current round after giving their place to a late joiner, at most. */
  maxReserved: 3,
  /** The host may change the number of bots once per this interval. */
  settingsIntervalMs: 2_000,
  /** And everything else in the room settings so many times within this window, ms. */
  settingsBurst: { changes: 10, ms: 10_000 },
  /** Bot roster changes (adding or removing bots) a room accepts per minute. */
  rosterChangesPerMinute: 10,
} as const;

/** Incoming WebSocket messages per connection per second before it is closed (spec game-hosting). */
export const MESSAGE_RATE_LIMIT = 30;

/**
 * Bot difficulty (spec bot-players): reaction, sight, aim, memory and nerve. `aimErrorDeg` is how
 * far off its hand net comes down at most, to the sides; half of it up and down. The cat's speeds are
 * fractions of the cat's own speed: it walks while it searches and runs when it chases, always a
 * little slower than a mouse, so that running away in the open works. `wobbleNotice` is the chance
 * that the cat makes something of one wobble it saw, `tailNotice` the chance per second while a tail
 * tip shows. `maskChance` is how often a mouse uses a charge when it could; `maskNerve` is how close
 * the cat may come, m, before a disguised mouse runs. `cheeseCalmMs` is how long a mouse has to go without
 * seeing the cat before it dares to fetch cheese, `rescueCalmMs` the same for opening the cage.
 */
export const BOT_LEVEL = {
  easy: { reactionMs: 460, viewRange: 8, aimErrorDeg: 17, fleeDistance: 2.5, memory: 6, swingRange: 1.3, searchSpeed: 0.6, chaseSpeed: 0.8, lookMs: 1100, swingDelayMs: 300, missPauseMs: 1100, patienceMs: 7_000, wobbleNotice: 0.15, tailNotice: 0.05, maskChance: 0.4, maskNerve: 1.6, cheeseCalmMs: 25_000, rescueCalmMs: 26_000 },
  normal: { reactionMs: 450, viewRange: 8, aimErrorDeg: 10, fleeDistance: 3.5, memory: 6, swingRange: 1.5, searchSpeed: 0.55, chaseSpeed: 0.8, lookMs: 1100, swingDelayMs: 270, missPauseMs: 1000, patienceMs: 5_500, wobbleNotice: 0.35, tailNotice: 0.15, maskChance: 0.7, maskNerve: 1.0, cheeseCalmMs: 15_000, rescueCalmMs: 12_000 },
  hard: { reactionMs: 450, viewRange: 12, aimErrorDeg: 5, fleeDistance: 4.5, memory: 9, swingRange: 1.6, searchSpeed: 0.52, chaseSpeed: 0.84, lookMs: 800, swingDelayMs: 160, missPauseMs: 900, patienceMs: 6_500, wobbleNotice: 0.5, tailNotice: 0.28, maskChance: 0.9, maskNerve: 0.7, cheeseCalmMs: 13_000, rescueCalmMs: 8_000 },
} as const;

/**
 * How a level fits itself to the room (worker/bots/level.ts). `BOT_LEVEL` holds for up to `crowd.from`
 * mice per hiding spot; toward `crowd.full` the cat's reaction and swing get slower, by `reaction` at most.
 * `far` is about the way a cat walks to look at every hiding spot: from `from` m on the level moves toward
 * the values below, all the way at `full` m, times the difficulty's `share`; only the patience with cheese
 * goes on growing, up to `cheeseMost` times that. Plain numbers are factors, speeds are fractions of the
 * cat's own, and `notice` is how many chances the cat gets where it had one to notice a disguise.
 * `chaseSpeed` stays below a mouse's 3 m/s and `searchSpeed` below `BOT_TUNING.chargeSpeed`, or mouse bots
 * would run from a cat that only walks by.
 * `cage`: with the cage most mice have to be caught twice. From `from` mice on the cat gets surer, all the way
 * at `full`, and mouse bots wait `calm` times as long before they go to open it: there are more of them to do it.
 */
export const BOT_ROOM = {
  cage: { from: 3, full: 9, reaction: 0.6, swingDelay: 0.35, aim: 0.5, look: 0.8, calm: { easy: 2.5, normal: 5.5, hard: 10 } },
  crowd: { from: 0.26, full: 0.45, reaction: 0.3 },
  far: { from: 55, full: 115, share: { easy: 0.45, normal: 1, hard: 1 }, reaction: 0.35, look: 0.75, swingDelay: 0.7, aim: 0.62, patience: 1.5, notice: 2, searchSpeed: 0.64, chaseSpeed: 0.88, cheeseCalm: 2.5, cheeseMost: 1.8 },
} as const;

/** The rest of the bots' tuning, the same for every difficulty. */
export const BOT_TUNING = {
  /**
   * How many more reaction times a cat bot needs to notice a mouse that sits still: up to `stillFar`
   * at the end of its view range, and `stillPeek` on top when only one or two of the mouse's five
   * sample points show.
   */
  stillFar: 6,
  stillPeek: 5,
  /** Of a still mouse nearer than this (m) that shows more of itself, what the cat saw counts on after a glance away of up to so many ms. */
  plainWithin: 4,
  glanceAwayMs: 2000,
  /** The cat looks down at a mouse nearer than this (m) before its feet, which is below its level view. */
  lookDown: 0.7,
  /** The cat looks at a hiding spot from at least this far (m): closer, a mouse is below its level view. */
  lookFrom: 1.3,
  /** After a look at a spot it walks on and keeps looking to both sides for this long, */
  glanceMs: 1600,
  /** and a spot within this distance (m) that it had in view from there needs no look of its own. */
  sameLook: 3,
  /** The cat stops this far (m) from a mouse the net can reach, for the same reason. */
  standOff: 1.15,
  /** It remembers a mouse that did drop out of its view at its feet for this long. */
  atFeetMs: 900,
  /** For so long it takes the mouse to run on as it did, and turns after it; */
  runsOnMs: 350,
  /** when it has it in view again within this time it needs no second look to know it. */
  lostMs: 500,
  /** A mouse within the net's distance but out of its way (a high shelf) is left after this long, */
  barredMs: 1500,
  /** and a mouse it gave up on is left alone for this long. */
  ignoreMs: 8000,
  /** It leaves the mouse it chases for another one only when that is nearer by this much (m), */
  switchBy: 1,
  /** walks its way around an obstacle until the mouse has moved this far (m), */
  replanAfter: 0.8,
  /** and after chasing within `stallRadius` (m) for `stallMs` it searches elsewhere for `calmMs`. */
  stallRadius: 0.6,
  stallMs: 3000,
  calmMs: 5000,
  /** So it does, by another way, when it has been trying to get on for this long and is still within so many metres. */
  headwayMs: 4000,
  headwayWithin: 1.7,
  /** After losing a mouse the cat searches near that place for this long. */
  focusMs: 12_000,
  /** A mouse runs from a cat this close (m) and facing it, whatever the cat does, */
  tooClose: 1.5,
  /** and from one within its flee distance that gets nearer faster than this (m/s): it runs. */
  chargeSpeed: 2.2,
  /** The cat swings at a suspicious object from here (m): one so low is below its view any closer. */
  objectStandOff: 1.4,
  /** An object it swung at that was only an object is left alone for this long. */
  clearedMs: 15_000,
  /** An object hopping behind something solid is heard over this part of the distance only. */
  muffled: 0.5,
  /** An object this close (m) to where a hop was heard is worth a swing. */
  heardWithin: 0.7,
  /** The cat notices an object in its view that has turned by more than this (rad). */
  turnedBy: 0.17,
  /** Crumbs are small: the cat makes them out from this close (m), and looks for a new end this often. */
  crumbSight: 5,
  crumbMs: 700,
  /** A mouse with cheese is worth this much more way to the cat, m. */
  carrierBonus: 2,
  /** A mouse fetching cheese turns back when it sees the cat this much farther off than it flees from, m. */
  errandCare: 1,
  /** Mouse bots wait up to this much longer than their calm time, each its own. */
  cheeseJitterMs: 10_000,
  /** After one run nobody sets out for this many calm times. */
  cheeseRest: 1.5,
  /** The cat goes to a cord it heard when the way there is at most this long (m), */
  lampWay: 16,
  /** and leaves it when the light would be back this soon after its arrival anyway, ms. */
  lampLeft: 4000,
  /** How likely a mouse bot pulls a cord or the lever of the fuse box: before a cheese run, when the cat comes into its room, and passing by on the run. */
  lampChance: { cheese: 0.35, cat: 0.35, passing: 0.5 },
  /** How likely the cat goes to look where it saw a prank. */
  prankNotice: 0.5,
  /** A ghost bot goes to objects within this distance of the cat (m), */
  prankNear: 5,
  /** floats this high above one (m) and keeps this far from a hiding mouse (m), */
  prankAbove: 1.2,
  prankApart: 1.3,
  /** pranks again after a rest between these, ms, and never sooner than this after another ghost's prank. */
  prankRestMs: [14_000, 30_000],
  prankBreakMs: 8_000,
  /** Mouse bots go this far (m) to a cord, and after one of them pulled, the others wait this long, ms. */
  lampDetour: 6,
  /** The fuse box is worth more way to them (m), this often when they think of a cord. */
  fuseDetour: 16,
  fuseChance: 0.5,
  lampRestMs: 12_000,
  /** A mouse bot out of the cage hides at least this far from it (m). A cat it knows this near to the cage keeps mouse bots away. */
  freedAway: 4,
  /** After one of them was there, nobody sets out for this many calm times. */
  rescueRest: 1.8,
  cageGuarded: 6,
} as const;

/** The cat's items and bots: how many a bot cat buys at most, and how often a bot mouse buys a spare mask when it can. */
export const BOT_SHOP = {
  items: { easy: 1, normal: 1, hard: 2 },
  spare: { easy: 0.3, normal: 0.5, hard: 0.7 },
} as const;

export const BOT_ITEMS = {
  /** The cat throws a popper where at least this many hiding spots are near that it has not looked at, */
  popperSpots: 6,
  /** or this many when it has just lost a mouse there. */
  popperLost: 2,
  /** It puts a trap down this close to right on the way, and this far from the last one, m. */
  trapAim: 0.08,
  trapApart: 4,
  /** What a popper showed is worth going to for this long, ms. */
  tipMs: 15_000,
  /** A mouse makes out a trap from this close, m, */
  trapSight: 5,
  /** and takes this much more way to go around one: on the run, and with time to choose, m. */
  trapDetour: { running: 4, calm: 30 },
} as const;

/**
 * The net gun and bots. A bot cat shoots at a mouse it has chased for `afterMs`, from between `near` and `far` m, `errorDeg`
 * off at most, and aims at where the mouse will be by `lead` of its speed. A mouse bot that sees a net come steps aside with
 * the chance `dodge`.
 */
export const BOT_GUN = {
  near: 2.2,
  far: 7,
  easy: { afterMs: 1500, errorDeg: 4, lead: 0.3, dodge: 0.15 },
  normal: { afterMs: 900, errorDeg: 3, lead: 0.8, dodge: 0.4 },
  hard: { afterMs: 500, errorDeg: 1.5, lead: 1, dodge: 0.7 },
} as const;

/**
 * The echo and bots. A bot cat calls `waitMs` (from, to) after it could, while it searches. It calls sooner where at least
 * `spots` hiding spots are in reach that it has not looked at (as a part of all of them), and at once when it has just `lost`
 * a mouse. It goes to the nearest thing the echo showed. `suspect` is how likely it swings at an object inside a blurred spot. A mouse the wave went over runs with the chance `run`, or `runMasked` in disguise.
 */
export const BOT_ECHO = {
  easy: { waitMs: [30_000, 60_000], spots: 0, lost: false, suspect: 0.1, run: 0.6, runMasked: 0 },
  normal: { waitMs: [15_000, 35_000], spots: 0.25, lost: false, suspect: 0.1, run: 0.9, runMasked: 0 },
  hard: { waitMs: [4_000, 14_000], spots: 0.35, lost: true, suspect: 0.35, run: 1, runMasked: 0.05 },
} as const;

/**
 * The finale and bots. A cat bot uses `hurry` of its extra speed. A mouse bot goes for cheese after `calm` of its usual wait,
 * because of the coins, and runs from a cat this much (`wary`) farther away.
 */
export const BOT_FINALE = {
  easy: { hurry: 0.5, calm: 1, wary: 1 },
  normal: { hurry: 1, calm: 0.7, wary: 1.1 },
  hard: { hurry: 1, calm: 0.5, wary: 1.2 },
} as const;

/**
 * The cage and bots. A mouse bot goes to open it when it is calm (`rescueCalmMs`), if the way is no longer than `wayMost` m, one
 * bot at a time; it does not go while it knows the cat near the cage. A cat bot goes to look with the chance `listen` when it
 * hears the door, and while somebody is in the cage, places to search within `BOT_TUNING.cageGuarded` m of it are `keeps` times
 * as far to it as they are.
 */
export const BOT_CAGE = {
  easy: { wayMost: 25, listen: 0.6, keeps: 0.7 },
  normal: { wayMost: 35, listen: 0.8, keeps: 0.5 },
  hard: { wayMost: 45, listen: 1, keeps: 0.4 },
} as const;

/** Several cats in one round (Infection). */
export const BOT_PACK = {
  /** A cat bot searches this far (m) from where the other cats are and go to, if there is such a place, */
  apart: 5,
  /** and not where another one has looked at most this long ago, ms. */
  latelyMs: 20_000,
  /** What two cats go for this close together (m) is the same; it is the nearer one's, */
  same: 1.5,
  /** and the other one takes a mouse of its own that is at most this much farther, m. */
  leave: 4,
  /** A mouse bot that runs keeps clear of every cat it has seen this long ago, ms. */
  fleeMemoryMs: 5_000,
  /** The way a cat walks is longer than the straight line, about so many times. */
  wayRound: 1.3,
  /** With each cat more, every cat bot takes this much longer to notice and to swing, and looks around this much longer. */
  ease: {
    easy: { reaction: 0.1, swingDelay: 0.05, look: 0.05 },
    normal: { reaction: 0.4, swingDelay: 0.25, look: 0.15 },
    hard: { reaction: 0.4, swingDelay: 0.25, look: 0.15 },
  },
} as const;

/** Route searches all bots of a room may make in one tick (spec bot-players, bounded bot work). */
export const BOT_SEARCHES_PER_TICK = 4;

/** Half the horizontal field of view of the cat's camera, degrees (the same for every difficulty). */
export const BOT_VIEW_HALF_DEG = 48;
/** The same vertically; it looks level while searching. */
export const BOT_VIEW_HALF_V_DEG = 32;
