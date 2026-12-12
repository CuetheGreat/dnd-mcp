/**
 * Narrative flavor text for dice roll outcomes, layered on top of dice.ts/character.ts's pure
 * mechanics. No MCP/transport imports -- same hard boundary as dice.ts/character.ts.
 *
 * Every tool that surfaces a roll gets a `flavor` string describing how dramatically it went,
 * banded into five tiers. For anything rolled against a target number (a DC or AC), the tier is
 * driven by margin -- how far the total cleared or missed the target -- with a natural 20/1
 * shifting the tier rather than overriding success/failure outright (5e's own rules don't make
 * nat 1/20 auto-succeed/fail ability checks or saves, only attacks/death saves already do,
 * and this module never changes those booleans, only how the outcome reads). For rolls with no
 * target number (a bare notation roll, a d20 with no DC, a damage roll), the tier instead bands
 * how good the numbers themselves were relative to the roll's own possible range.
 */

import type { Ability, AttackResult } from "./character.js"
import { parseDamageNotation, parseNotation, uniformPick, type CheckResult, type D20RollResult, type DamageRollResult, type RollResult } from "./dice.js"

export type OutcomeTier =
  | "criticalSuccess"
  | "strongSuccess"
  | "marginalSuccess"
  | "failure"
  | "criticalFailure"

/** Margin thresholds for target-number-based rolls (checks/saves/attacks/death saves). */
const CRITICAL_MARGIN = 10
const STRONG_MARGIN = 5

/** Bands a roll made against a DC/AC into a tier by margin, with nat 20/1 as tier-shifters. */
export function tierFromMargin(
  success: boolean,
  isCriticalHit: boolean,
  isCriticalMiss: boolean,
  margin: number,
): OutcomeTier {
  if (success) {
    if (isCriticalHit || margin >= CRITICAL_MARGIN) return "criticalSuccess"
    if (margin >= STRONG_MARGIN) return "strongSuccess"
    return "marginalSuccess"
  }
  if (isCriticalMiss || margin <= -CRITICAL_MARGIN) return "criticalFailure"
  return "failure"
}

/** Percentile-of-possible-range thresholds for target-number-free rolls. */
const QUALITY_CRITICAL = 0.85
const QUALITY_STRONG = 0.6
const QUALITY_MARGINAL = 0.35
const QUALITY_FAILURE = 0.15

/** Bands a roll with no target number by how close its total landed to the best possible roll. */
export function tierFromQuality(total: number, min: number, max: number): OutcomeTier {
  const percentile = max > min ? (total - min) / (max - min) : 1
  if (percentile >= QUALITY_CRITICAL) return "criticalSuccess"
  if (percentile >= QUALITY_STRONG) return "strongSuccess"
  if (percentile >= QUALITY_MARGINAL) return "marginalSuccess"
  if (percentile >= QUALITY_FAILURE) return "failure"
  return "criticalFailure"
}

type FlavorTable = Record<OutcomeTier, string[]>

export const ABILITY_CHECK_FLAVOR: Record<Ability, FlavorTable> = {
  str: {
    criticalSuccess: [
      "You put your whole body into it and the obstacle simply gives way.",
      "Raw power wins out -- whatever stood in your way doesn't stand anymore.",
    ],
    strongSuccess: [
      "You muscle through it with room to spare.",
      "A solid, confident show of strength gets the job done.",
    ],
    marginalSuccess: [
      "You strain and just barely force it through.",
      "It takes everything you've got, but it moves.",
    ],
    failure: [
      "You heave, but it won't budge.",
      "Your strength isn't enough this time.",
    ],
    criticalFailure: [
      "You throw your full weight into it and something in you gives out first.",
      "You lose your footing entirely and stumble, spent, having accomplished nothing.",
    ],
  },
  dex: {
    criticalSuccess: [
      "Every movement lands exactly where you meant it to -- flawless.",
      "You slip through with effortless precision.",
    ],
    strongSuccess: [
      "Quick and controlled, you make it look easy.",
      "Your reflexes carry you through cleanly.",
    ],
    marginalSuccess: [
      "It gets messy, but you recover just in time.",
      "It's clumsy, but you make it work.",
    ],
    failure: [
      "You're a half-step too slow.",
      "Your timing is off and it slips away from you.",
    ],
    criticalFailure: [
      "You badly misjudge the movement and nearly go sprawling.",
      "Your foot catches and the whole attempt collapses in an instant.",
    ],
  },
  con: {
    criticalSuccess: [
      "Your body simply refuses to quit, shrugging off the strain entirely.",
      "You power through without so much as breaking a sweat.",
    ],
    strongSuccess: [
      "You grit your teeth and push past it comfortably.",
      "Your endurance holds firm.",
    ],
    marginalSuccess: [
      "You're shaking by the end, but you hold on.",
      "It costs you, but your body doesn't give out.",
    ],
    failure: [
      "Your body starts to give out under the strain.",
      "You can't keep pushing -- it's too much.",
    ],
    criticalFailure: [
      "Your body buckles all at once, completely overwhelmed.",
      "You gray out for a moment, pushed well past your limit.",
    ],
  },
  int: {
    criticalSuccess: [
      "The answer clicks into place instantly, along with a detail you weren't even looking for.",
      "You piece it together with startling clarity.",
    ],
    strongSuccess: [
      "You work through it methodically and land on the right answer.",
      "Your reasoning holds up cleanly.",
    ],
    marginalSuccess: [
      "You get there, but only after second-guessing yourself.",
      "The logic is shaky, but it's basically right.",
    ],
    failure: [
      "You can't quite make the pieces fit.",
      "Your reasoning leads nowhere useful.",
    ],
    criticalFailure: [
      "You draw a confident conclusion that turns out to be completely wrong.",
      "Your mind goes blank at the worst possible moment.",
    ],
  },
  wis: {
    criticalSuccess: [
      "Something catches your attention that everyone else would have missed entirely.",
      "Your instincts are dead on -- you read the situation perfectly.",
    ],
    strongSuccess: [
      "You get a clear, reliable read on things.",
      "Your gut steers you right.",
    ],
    marginalSuccess: [
      "You notice something, though you're not fully sure what it means.",
      "A vague sense of it comes through, nothing more.",
    ],
    failure: [
      "Nothing useful stands out to you.",
      "Whatever there was to notice slips past you.",
    ],
    criticalFailure: [
      "You completely misread the situation.",
      "Your instincts point you the wrong way entirely.",
    ],
  },
  cha: {
    criticalSuccess: [
      "Your words land perfectly -- exactly the right tone, exactly the right moment.",
      "You win everyone over completely, with room to spare.",
    ],
    strongSuccess: [
      "You make your case well and it clearly lands.",
      "Your presence carries the moment.",
    ],
    marginalSuccess: [
      "It's an awkward pitch, but it just barely gets through.",
      "You stumble over the delivery, yet somehow it works.",
    ],
    failure: [
      "Your words don't land the way you hoped.",
      "Nobody is buying it.",
    ],
    criticalFailure: [
      "You badly misjudge the moment and the mood turns against you.",
      "Whatever you meant to say comes out all wrong.",
    ],
  },
}

export const SAVING_THROW_FLAVOR: Record<Ability, FlavorTable> = {
  str: {
    criticalSuccess: [
      "You plant your feet and hold your ground without giving an inch.",
      "You brace against it and it simply can't move you.",
    ],
    strongSuccess: [
      "You resist it cleanly, staying firmly on your feet.",
      "Your grip holds and you shrug the force off.",
    ],
    marginalSuccess: [
      "You're shoved back a step, but you stay upright.",
      "It nearly takes you off your feet, but you hang on.",
    ],
    failure: [
      "The force is too much and it gets the better of you.",
      "You can't hold your ground.",
    ],
    criticalFailure: [
      "You're thrown completely off balance, unable to resist at all.",
      "It overpowers you outright, with nothing you can do about it.",
    ],
  },
  dex: {
    criticalSuccess: [
      "You dive clear at the last instant, completely unscathed.",
      "You read it coming and get entirely out of the way.",
    ],
    strongSuccess: [
      "You duck aside in time, mostly clear of it.",
      "Quick reflexes get you out of the worst of it.",
    ],
    marginalSuccess: [
      "You get partly clear and avoid the worst of it.",
      "You get partly clear, catching a glancing effect.",
    ],
    failure: [
      "You're not quick enough to get out of the way.",
      "It catches you before you can react.",
    ],
    criticalFailure: [
      "You freeze at exactly the wrong moment and take it head-on.",
      "You stumble right into the worst of it.",
    ],
  },
  con: {
    criticalSuccess: [
      "Your body shakes it off entirely, barely affected at all.",
      "You weather it without missing a beat.",
    ],
    strongSuccess: [
      "You grit through it and stay steady.",
      "Your constitution holds firm against it.",
    ],
    marginalSuccess: [
      "It hits you hard, but you keep functioning.",
      "You feel it, but your body holds together.",
    ],
    failure: [
      "Your body can't fully resist it.",
      "It takes a real toll on you.",
    ],
    criticalFailure: [
      "Your body gives out completely under the effect.",
      "It hits you at full force, with nothing held back.",
    ],
  },
  int: {
    criticalSuccess: [
      "Your mind stays completely clear and unshaken.",
      "You see through it entirely, unaffected.",
    ],
    strongSuccess: [
      "You keep your wits about you against it.",
      "Your mind holds steady.",
    ],
    marginalSuccess: [
      "It rattles you, but you keep your thoughts together.",
      "You push back against it, if only barely.",
    ],
    failure: [
      "It gets past your defenses.",
      "Your mind can't fully resist it.",
    ],
    criticalFailure: [
      "It takes hold of your mind completely.",
      "Your thoughts scatter, utterly overwhelmed by it.",
    ],
  },
  wis: {
    criticalSuccess: [
      "Your resolve doesn't waver for a moment.",
      "You see it for what it is and it has no hold on you.",
    ],
    strongSuccess: [
      "Your will holds firm against it.",
      "You stay grounded through it.",
    ],
    marginalSuccess: [
      "It shakes you, but your resolve doesn't break.",
      "You waver for a moment before steadying yourself.",
    ],
    failure: [
      "Your resolve isn't enough to fully resist it.",
      "It gets under your guard.",
    ],
    criticalFailure: [
      "Your will breaks completely against it.",
      "It takes hold of you entirely.",
    ],
  },
  cha: {
    criticalSuccess: [
      "You stand your ground, completely unshaken by it.",
      "Your sense of self holds firm, untouched.",
    ],
    strongSuccess: [
      "You resist it, staying firmly yourself.",
      "You push back against it with confidence.",
    ],
    marginalSuccess: [
      "It gets to you a little, but you hold your sense of self.",
      "You waver, but don't fully give in.",
    ],
    failure: [
      "It gets past your defenses.",
      "You can't fully push it away.",
    ],
    criticalFailure: [
      "It completely overwhelms your sense of self.",
      "You give in to it entirely.",
    ],
  },
}

export const ATTACK_FLAVOR: Record<Ability, FlavorTable> = {
  str: {
    criticalSuccess: [
      "You put everything behind the blow and it lands with devastating force.",
      "A crushing, full-strength hit finds its mark perfectly.",
    ],
    strongSuccess: [
      "A solid, powerful hit connects cleanly.",
      "You drive the blow home with confidence.",
    ],
    marginalSuccess: [
      "The strike lands, though not as clean as you'd like.",
      "You just barely muscle the hit through their guard.",
    ],
    failure: [
      "Your swing is turned aside.",
      "The blow doesn't get through.",
    ],
    criticalFailure: [
      "You overcommit to the swing and it goes wide, throwing you off balance.",
      "The strike misses badly, leaving you exposed.",
    ],
  },
  dex: {
    criticalSuccess: [
      "A precise, perfectly placed strike slips right through their defenses.",
      "You find the exact opening and make it count.",
    ],
    strongSuccess: [
      "A quick, clean hit lands true.",
      "Your strike finds its mark with confidence.",
    ],
    marginalSuccess: [
      "It's an awkward angle, but the hit still connects.",
      "You just clip them, barely getting through.",
    ],
    failure: [
      "They read your movement and avoid it.",
      "The strike doesn't connect.",
    ],
    criticalFailure: [
      "You badly misjudge the distance and the attack goes nowhere near them.",
      "Your footing slips at the worst moment, and the strike misses completely.",
    ],
  },
  con: {
    criticalSuccess: [
      "You bull straight through their guard with unstoppable force.",
      "The hit lands with brutal, relentless power.",
    ],
    strongSuccess: [
      "A steady, forceful blow connects.",
      "You bear down and the hit lands solidly.",
    ],
    marginalSuccess: [
      "The hit lands, but it costs you some of your own steam.",
      "You push through and just barely connect.",
    ],
    failure: [
      "The attack doesn't land.",
      "They shrug your attempt off entirely.",
    ],
    criticalFailure: [
      "You overextend and the attack goes nowhere.",
      "You lose your footing mid-swing and miss badly.",
    ],
  },
  int: {
    criticalSuccess: [
      "You calculate the exact weak point and strike it perfectly.",
      "A carefully placed, textbook-perfect hit lands.",
    ],
    strongSuccess: [
      "A well-aimed hit connects as intended.",
      "Your calculated approach pays off cleanly.",
    ],
    marginalSuccess: [
      "Your aim is slightly off, but the hit still connects.",
      "The strike lands, though not quite where you planned.",
    ],
    failure: [
      "Your calculated approach doesn't pan out.",
      "The strike misses its intended mark.",
    ],
    criticalFailure: [
      "Your aim is completely off and the attack goes wide.",
      "You misjudge the opening entirely and miss badly.",
    ],
  },
  wis: {
    criticalSuccess: [
      "You anticipate their exact movement and the strike lands perfectly.",
      "Reading them flawlessly, you land the hit with ease.",
    ],
    strongSuccess: [
      "You read the opening well and the hit connects.",
      "Your instincts guide the strike home cleanly.",
    ],
    marginalSuccess: [
      "You sense an opening and just barely capitalize on it.",
      "The hit connects, though your read on them was shaky.",
    ],
    failure: [
      "You misread their movement and the attack doesn't land.",
      "The opening you saw wasn't really there.",
    ],
    criticalFailure: [
      "You completely misjudge their movement and miss badly.",
      "Your read on them is entirely wrong, and the attack goes nowhere.",
    ],
  },
  cha: {
    criticalSuccess: [
      "With sheer force of will you press the attack home perfectly.",
      "Every ounce of your presence goes into the strike, and it lands true.",
    ],
    strongSuccess: [
      "You press forward with confidence and the hit connects.",
      "The attack lands with conviction behind it.",
    ],
    marginalSuccess: [
      "You push through hesitation and just barely land the hit.",
      "The strike connects, though your confidence wavered.",
    ],
    failure: [
      "Your nerve falters and the attack doesn't land.",
      "The strike doesn't carry through.",
    ],
    criticalFailure: [
      "You hesitate at the worst moment and the attack goes nowhere.",
      "Your confidence completely deserts you mid-swing, and you miss badly.",
    ],
  },
}

/** A hit that does no damage (an immune target) -- the roll-quality tables would otherwise narrate a blow that did nothing. */
export const IMMUNE_HIT_FLAVOR: string[] = [
  "The blow lands, but it does nothing to them.",
  "You connect cleanly, and they don't even flinch.",
]

export const DEATH_SAVE_FLAVOR: FlavorTable = {
  criticalSuccess: [
    "A sudden gasp -- their eyes snap open and they claw back from the brink entirely.",
    "Against all odds, they surge back to consciousness on their own.",
  ],
  strongSuccess: [
    "Their pulse steadies -- still down, but holding on firmly.",
    "A shallow breath, but a steady one. They're not slipping away yet.",
  ],
  marginalSuccess: [
    "Barely -- their pulse flutters but doesn't fade.",
    "It's close, but they're still holding on.",
  ],
  failure: [
    "Their breathing grows shallower.",
    "They slip a little further away.",
  ],
  criticalFailure: [
    "Their body convulses -- they're slipping fast, dangerously close to the end.",
    "A sudden, violent turn for the worse. Time is running out.",
  ],
}

export const GENERIC_CHECK_FLAVOR: FlavorTable = {
  criticalSuccess: ["An outstanding result -- nothing about it was close.", "It couldn't have gone better."],
  strongSuccess: ["A clean, confident success.", "It clears the mark comfortably."],
  marginalSuccess: ["It just barely clears the mark.", "A narrow, scraping success."],
  failure: ["It falls short.", "Not quite enough."],
  criticalFailure: ["A disastrous result -- it falls far short.", "About as badly as it could have gone."],
}

export const GENERIC_ROLL_FLAVOR: FlavorTable = {
  criticalSuccess: ["The dice couldn't have landed better.", "An exceptional roll."],
  strongSuccess: ["A strong roll.", "Better than average, and it shows."],
  marginalSuccess: ["A middling roll -- nothing remarkable either way.", "An average result."],
  failure: ["A weak roll.", "Below average, and it shows."],
  criticalFailure: ["About as poor a roll as there is.", "The dice give up almost nothing."],
}

export const D20_ROLL_FLAVOR: FlavorTable = {
  criticalSuccess: ["A natural 20 -- as good as the die gets.", "The die lands on 20, practically glowing."],
  strongSuccess: ["A strong roll on the die.", "A high roll, well above average."],
  marginalSuccess: ["A middling roll -- right down the middle.", "An average result on the die."],
  failure: ["A weak roll on the die.", "A low roll, below average."],
  criticalFailure: ["A natural 1 -- as bad as the die gets.", "The die lands on 1, about as poor as it gets."],
}

export const DAMAGE_ROLL_FLAVOR: FlavorTable = {
  criticalSuccess: ["The blow lands with devastating force.", "A brutal, maximal hit."],
  strongSuccess: ["A powerful hit, well above average damage.", "The strike lands hard."],
  marginalSuccess: ["A middling hit -- solid, unremarkable damage.", "An average amount of damage gets through."],
  failure: ["A glancing hit, doing little damage.", "The blow barely registers."],
  criticalFailure: ["A weak, barely-there hit.", "The strike does almost nothing."],
}

/** Flavor for a `character.rollAbilityCheck` result (ability check or saving throw). */
export function flavorForCheck(result: CheckResult, ability: Ability, isSavingThrow: boolean): string {
  const tier = tierFromMargin(
    result.success,
    result.roll.isCriticalHit,
    result.roll.isCriticalMiss,
    result.roll.total - result.dc,
  )
  const table = isSavingThrow ? SAVING_THROW_FLAVOR[ability] : ABILITY_CHECK_FLAVOR[ability]
  return uniformPick(table[tier])
}

/** Flavor for a bare `rollCheck` result with no character/ability attached (the `roll_check` tool). */
export function flavorForGenericCheck(result: CheckResult): string {
  const tier = tierFromMargin(
    result.success,
    result.roll.isCriticalHit,
    result.roll.isCriticalMiss,
    result.roll.total - result.dc,
  )
  return uniformPick(GENERIC_CHECK_FLAVOR[tier])
}

/** Flavor for a `character.attack` result. */
export function flavorForAttack(result: AttackResult, ability: Ability): string {
  if (result.hit && result.damage?.total === 0) {
    return uniformPick(IMMUNE_HIT_FLAVOR)
  }
  const tier = tierFromMargin(
    result.hit,
    result.roll.isCriticalHit,
    result.roll.isCriticalMiss,
    result.roll.total - result.targetAC,
  )
  return uniformPick(ATTACK_FLAVOR[ability][tier])
}

/** Flavor for a `character.rollDeathSave` outcome (fixed DC 10, no ability). */
export function flavorForDeathSave(outcome: { roll: D20RollResult; success: boolean }): string {
  const tier = tierFromMargin(
    outcome.success,
    outcome.roll.isCriticalHit,
    outcome.roll.isCriticalMiss,
    outcome.roll.total - 10,
  )
  return uniformPick(DEATH_SAVE_FLAVOR[tier])
}

/** Flavor for a bare `rollNotation` result (the `roll` tool) -- no target number, banded by quality. */
export function flavorForRoll(result: RollResult): string {
  const { count, sides } = parseNotation(result.notation)
  const min = count * 1 + result.modifier
  const max = count * sides + result.modifier
  const tier = tierFromQuality(result.total, min, max)
  return uniformPick(GENERIC_ROLL_FLAVOR[tier])
}

/** Flavor for a bare `rollD20` result (roll_check without a DC) -- no DC, banded on the die face itself. */
export function flavorForD20(result: D20RollResult): string {
  // The critical tiers' lines name a natural 20/1, so only those faces may land in them.
  const banded = tierFromQuality(result.chosen, 1, 20)
  const tier =
    result.chosen === 20 ? "criticalSuccess"
    : result.chosen === 1 ? "criticalFailure"
    : banded === "criticalSuccess" ? "strongSuccess"
    : banded === "criticalFailure" ? "failure"
    : banded
  return uniformPick(D20_ROLL_FLAVOR[tier])
}

/** Flavor for a `rollDamage` result (the `roll` tool with damage flags) -- no target number, banded by quality. */
export function flavorForDamage(result: DamageRollResult): string {
  const { count, sides } = parseDamageNotation(result.notation)
  const diceCount = result.critical ? count * 2 : count
  const min = diceCount * 1 + result.modifier + result.flatBonus
  const max = diceCount * sides + result.modifier + result.flatBonus
  // Vulnerable/resistant scale `total` after the roll, which would otherwise skew the
  // percentile -- band on the dice themselves instead, since that's what "how good was the
  // roll" is really about.
  const preScaledTotal = result.rolls.reduce((sum, r) => sum + r, 0) + result.modifier + result.flatBonus
  const tier = tierFromQuality(preScaledTotal, min, max)
  if (result.critical && (tier === "failure" || tier === "criticalFailure" || tier === "marginalSuccess")) {
    return uniformPick(DAMAGE_ROLL_FLAVOR.strongSuccess)
  }
  return uniformPick(DAMAGE_ROLL_FLAVOR[tier])
}
