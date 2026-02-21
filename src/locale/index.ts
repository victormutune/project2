/**
 * Localization system for Football Slots
 * Handles standard and social casino terminology based on jurisdiction
 */

// Standard terms (default for real money casinos)
export const standardTerms = {
  // Bet related
  bet: 'BET',
  bets: 'BETS',
  betAmount: 'BET AMOUNT',
  totalBet: 'TOTAL BET',
  stake: 'STAKE',
  
  // Pay/Win related
  pay: 'PAY',
  pays: 'PAYS',
  paid: 'PAID',
  payout: 'PAYOUT',
  payOut: 'PAY OUT',
  paysOut: 'PAYS OUT',
  paidOut: 'PAID OUT',
  payTable: 'Pay Table',
  
  // Win related
  win: 'WIN',
  wins: 'WINS',
  won: 'WON',
  winFeature: 'WIN FEATURE',
  
  // Money/Currency related
  money: 'MONEY',
  cash: 'CASH',
  credit: 'CREDIT',
  balance: 'BALANCE',
  currency: 'CURRENCY',
  fund: 'FUND',
  
  // Buy/Purchase related
  buy: 'BUY',
  bought: 'BOUGHT',
  purchase: 'PURCHASE',
  atTheCostOf: 'AT THE COST OF',
  costOf: 'COST OF',
  buyBonus: 'BUY BONUS',
  bonusBuy: 'BONUS BUY',
  
  // Actions
  gamble: 'GAMBLE',
  wager: 'WAGER',
  betting: 'BETTING',
  deposit: 'DEPOSIT',
  withdraw: 'WITHDRAW',
  rebet: 'REBET',
  placeBets: 'PLACE YOUR BETS',
  
  // UI Labels
  demoBalance: 'DEMO BALANCE',
  autoSpins: 'Auto Spins',
  payer: 'PAYER',
  awarded: 'be awarded to player\'s accounts',
  
  // Buy Bonus Panel
  buyBonusPanelTitle: 'Buy Bonus',
  activateButton: 'ACTIVATE',
  buyButton: 'BUY'
};

// Social casino terms (for sweepstakes/social jurisdictions like stake.us)
export const socialTerms = {
  // Bet -> Play
  bet: 'PLAY',
  bets: 'PLAYS',
  betAmount: 'PLAY AMOUNT',
  totalBet: 'TOTAL PLAY',
  stake: 'PLAY AMOUNT',
  
  // Pay -> Win
  pay: 'WIN',
  pays: 'WINS',
  paid: 'WON',
  payout: 'WIN',
  payOut: 'WIN',
  paysOut: 'WON',
  paidOut: 'WON',
  payTable: 'Win Table',
  
  // Win (unchanged)
  win: 'WIN',
  wins: 'WINS',
  won: 'WON',
  winFeature: 'PLAY FEATURE',
  
  // Money -> Coins/Tokens
  money: 'COINS',
  cash: 'COINS',
  credit: 'BALANCE',
  balance: 'BALANCE',
  currency: 'TOKEN',
  fund: 'BALANCE',
  
  // Buy -> Play/Get
  buy: 'PLAY',
  bought: 'INSTANTLY TRIGGERED',
  purchase: 'PLAY',
  atTheCostOf: 'FOR',
  costOf: 'CAN BE PLAYED FOR',
  buyBonus: 'GET BONUS',
  bonusBuy: 'BONUS',
  
  // Actions -> Play
  gamble: 'PLAY',
  wager: 'PLAY',
  betting: 'PLAYING',
  deposit: 'GET COINS',
  withdraw: 'REDEEM',
  rebet: 'RESPIN',
  placeBets: 'COME AND PLAY',
  
  // UI Labels
  demoBalance: 'BALANCE',
  autoSpins: 'Auto Plays',
  payer: 'WINNER',
  awarded: 'appear in player\'s accounts',
  
  // Buy Bonus Panel -> Get Bonus Panel
  buyBonusPanelTitle: 'Get Bonus',
  activateButton: 'ACTIVATE',
  buyButton: 'PLAY'
};

/**
 * Locale manager class
 */
export class LocaleManager {
  private static instance: LocaleManager;
  private isSocialMode: boolean = false;
  private currentTerms: typeof standardTerms;
  
  private constructor() {
    this.currentTerms = standardTerms;
    this.checkSocialMode();
  }
  
  /**
   * Get singleton instance
   */
  static getInstance(): LocaleManager {
    if (!LocaleManager.instance) {
      LocaleManager.instance = new LocaleManager();
    }
    return LocaleManager.instance;
  }
  
  /**
   * Check URL parameter for social mode
   */
  private checkSocialMode(): void {
    const urlParams = new URLSearchParams(window.location.search);
    const socialParam = urlParams.get('social');
    this.isSocialMode = socialParam === 'true';
    this.currentTerms = this.isSocialMode ? socialTerms : standardTerms;
    
    console.log(`[Locale] Social mode: ${this.isSocialMode}`);
  }
  
  /**
   * Set social mode explicitly (called from StakeEngineManager)
   */
  setSocialMode(isSocial: boolean): void {
    this.isSocialMode = isSocial;
    this.currentTerms = isSocial ? socialTerms : standardTerms;
    console.log(`[Locale] Social mode set to: ${isSocial}`);
  }
  
  /**
   * Get if currently in social mode
   */
  getIsSocialMode(): boolean {
    return this.isSocialMode;
  }
  
  /**
   * Get a term with proper replacement for social mode
   */
  get(key: keyof typeof standardTerms): string {
    return this.currentTerms[key] || standardTerms[key] || key;
  }
  
  /**
   * Get all terms
   */
  getTerms(): typeof standardTerms {
    return this.currentTerms;
  }
  
  /**
   * Replace restricted terms in a string
   */
  replaceTerms(text: string): string {
    if (!this.isSocialMode) return text;
    
    // Replace terms in order of length (longest first to avoid partial replacements)
    const replacements: [RegExp, string][] = [
      [/\bplace your bets\b/gi, 'come and play'],
      [/\bwin feature\b/gi, 'play feature'],
      [/\bbuy bonus\b/gi, 'get bonus'],
      [/\bbonus buy\b/gi, 'bonus'],
      [/\btotal bet\b/gi, 'total play'],
      [/\bpaid out\b/gi, 'won'],
      [/\bpays out\b/gi, 'won'],
      [/\bpay out\b/gi, 'win'],
      [/\bpayout\b/gi, 'win'],
      [/\bcost of\b/gi, 'can be played for'],
      [/\bat the cost of\b/gi, 'for'],
      [/\bbetting\b/gi, 'playing'],
      [/\bstake\b/gi, 'play amount'],
      [/\bwager\b/gi, 'play'],
      [/\bgamble\b/gi, 'play'],
      [/\bbought\b/gi, 'instantly triggered'],
      [/\bpurchase\b/gi, 'play'],
      [/\bdeposit\b/gi, 'get coins'],
      [/\bwithdraw\b/gi, 'redeem'],
      [/\bcredit\b/gi, 'balance'],
      [/\bcurrency\b/gi, 'token'],
      [/\brebet\b/gi, 'respin'],
      [/\bmoney\b/gi, 'coins'],
      [/\bcash\b/gi, 'coins'],
      [/\bpayer\b/gi, 'winner'],
      [/\bpays\b/gi, 'wins'],
      [/\bpaid\b/gi, 'won'],
      [/\bpay\b/gi, 'win'],
      [/\bbets\b/gi, 'plays'],
      [/\bbet\b/gi, 'play'],
      [/\bbuy\b/gi, 'play'],
    ];
    
    let result = text;
    for (const [pattern, replacement] of replacements) {
      result = result.replace(pattern, replacement);
    }
    
    return result;
  }
}

/**
 * Get the locale manager instance
 */
export function getLocaleManager(): LocaleManager {
  return LocaleManager.getInstance();
}

/**
 * Convenience function to get a term
 */
export function t(key: keyof typeof standardTerms): string {
  return LocaleManager.getInstance().get(key);
}
