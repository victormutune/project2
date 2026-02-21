/**
 * Stake Engine Manager
 * Manages the game integration with Stake Engine RGS
 * Handles both RGS mode and Social/Demo mode
 */

import Phaser from 'phaser';
import {
  StakeEngineClient,
  StakeEngineError,
  fromRGSAmount,
  toRGSAmount,
  formatBalance,
  parseURLParams,
  isSocialCasinoCurrency
} from './StakeEngineClient';
import type {
  Balance,
  GameConfig,
  RoundData,
  Currency
} from './StakeEngineClient';
import { getLocaleManager } from '../locale';

// ============================================================================
// Types
// ============================================================================

export type GameMode = 'rgs' | 'social' | 'demo';

export interface StakeEngineManagerConfig {
  defaultBalance?: number;
  defaultBetLevels?: number[];
  defaultBetIndex?: number;
  onBalanceUpdate?: (balance: number, formatted: string) => void;
  onConfigLoaded?: (config: GameConfig) => void;
  onError?: (error: StakeEngineError) => void;
  onModeChange?: (mode: GameMode) => void;
}

export interface SpinResult {
  success: boolean;
  balance: number;
  round?: RoundData;
  error?: StakeEngineError;
}

// ============================================================================
// Stake Engine Manager
// ============================================================================

/**
 * Manages Stake Engine integration for the game
 */
export class StakeEngineManager extends Phaser.Events.EventEmitter {
  private client: StakeEngineClient | null = null;
  private _mode: GameMode = 'demo';
  private _balance: number = 1000; // Display balance
  private _currency: Currency = 'USD';
  private _config: GameConfig | null = null;
  private _betLevels: number[] = [100000, 200000, 500000, 1000000, 2000000, 5000000, 10000000];
  private _currentBetIndex: number = 3;
  private _currentRound: RoundData | null = null;
  private _initialized: boolean = false;
  
  // Callbacks
  private onBalanceUpdate?: (balance: number, formatted: string) => void;
  private onConfigLoaded?: (config: GameConfig) => void;
  private onError?: (error: StakeEngineError) => void;
  private onModeChange?: (mode: GameMode) => void;
  
  constructor(config?: StakeEngineManagerConfig) {
    super();
    
    if (config) {
      if (config.defaultBalance !== undefined) this._balance = config.defaultBalance;
      if (config.defaultBetLevels) this._betLevels = config.defaultBetLevels;
      if (config.defaultBetIndex !== undefined) this._currentBetIndex = config.defaultBetIndex;
      this.onBalanceUpdate = config.onBalanceUpdate;
      this.onConfigLoaded = config.onConfigLoaded;
      this.onError = config.onError;
      this.onModeChange = config.onModeChange;
    }
  }
  
  // ============================================================================
  // Getters
  // ============================================================================
  
  get mode(): GameMode { return this._mode; }
  get balance(): number { return this._balance; }
  get currency(): Currency { return this._currency; }
  get config(): GameConfig | null { return this._config; }
  get betLevels(): number[] { return this._betLevels; }
  get currentBetIndex(): number { return this._currentBetIndex; }
  get currentBet(): number { return this._betLevels[this._currentBetIndex] || 1000000; }
  get currentBetDisplay(): number { return fromRGSAmount(this.currentBet); }
  get currentRound(): RoundData | null { return this._currentRound; }
  get isInitialized(): boolean { return this._initialized; }
  get isRGSMode(): boolean { return this._mode === 'rgs'; }
  get isSocialMode(): boolean { return this._mode === 'social'; }
  get isDemoMode(): boolean { return this._mode === 'demo'; }
  get isSocialCasino(): boolean { 
    return this._config?.jurisdiction.socialCasino ?? false;
  }
  
  /**
   * Get formatted balance string
   */
  get formattedBalance(): string {
    return formatBalance({
      amount: toRGSAmount(this._balance),
      currency: this._currency
    });
  }
  
  /**
   * Get formatted current bet string
   */
  get formattedBet(): string {
    return formatBalance({
      amount: this.currentBet,
      currency: this._currency
    });
  }
  
  // ============================================================================
  // Initialization
  // ============================================================================
  
  /**
   * Initialize the manager - attempts RGS connection, falls back to demo
   */
  async initialize(): Promise<boolean> {
    // Check for URL parameters
    const params = parseURLParams();
    
    // Check for social mode from URL parameter
    const urlParams = new URLSearchParams(window.location.search);
    const socialParam = urlParams.get('social');
    const isSocialFromURL = socialParam === 'true';
    
    if (params) {
      // Try to connect to RGS
      this.client = new StakeEngineClient(
        params.sessionID,
        params.rgs_url,
        params.lang,
        params.device
      );
      
      try {
        const authResponse = await this.client.authenticate();
        
        // Successfully authenticated with RGS
        this._config = authResponse.config;
        this._betLevels = authResponse.config.betLevels;
        this._balance = fromRGSAmount(authResponse.balance.amount);
        this._currency = authResponse.balance.currency;
        this._currentRound = authResponse.round || null;
        
        // Set mode based on jurisdiction or URL parameter
        if (isSocialFromURL || 
            authResponse.config.jurisdiction.socialCasino || 
            isSocialCasinoCurrency(authResponse.balance.currency)) {
          this._mode = 'social';
          // Update locale manager for social mode
          getLocaleManager().setSocialMode(true);
        } else {
          this._mode = 'rgs';
          getLocaleManager().setSocialMode(false);
        }
        
        // Find and restore bet level
        // First check if there's an active round with saved bet
        if (this._currentRound && this._currentRound.event) {
          try {
            const savedEvent = JSON.parse(this._currentRound.event);
            if (savedEvent.betIndex !== undefined) {
              this._currentBetIndex = savedEvent.betIndex;
              console.log(`[StakeEngine] Restored bet index from round: ${this._currentBetIndex}`);
            }
          } catch (e) {
            // Use default bet level
            const defaultBet = authResponse.config.defaultBetLevel;
            const betIndex = this._betLevels.indexOf(defaultBet);
            if (betIndex !== -1) {
              this._currentBetIndex = betIndex;
            }
          }
        } else {
          // Use default bet level
          const defaultBet = authResponse.config.defaultBetLevel;
          const betIndex = this._betLevels.indexOf(defaultBet);
          if (betIndex !== -1) {
            this._currentBetIndex = betIndex;
          }
        }
        
        // Notify listeners
        this.onConfigLoaded?.(authResponse.config);
        this.emitBalanceUpdate();
        this.onModeChange?.(this._mode);
        this.emit('authenticated', authResponse);
        
        this._initialized = true;
        console.log(`[StakeEngine] Initialized in ${this._mode} mode`);
        console.log(`[StakeEngine] Bet levels: ${this._betLevels.map(fromRGSAmount).join(', ')}`);
        console.log(`[StakeEngine] Current bet index: ${this._currentBetIndex}, amount: ${fromRGSAmount(this.currentBet)}`);
        
        // Check for active round to resume
        if (this._currentRound && this._currentRound.state === 'active') {
          console.log('[StakeEngine] Active round found, emitting resumeRound event');
          this.emit('resumeRound', this._currentRound);
        }
        
        return true;
        
      } catch (error) {
        console.warn('[StakeEngine] RGS authentication failed, falling back to demo mode:', error);
        this.handleError(error as StakeEngineError);
      }
    }
    
    // Fall back to demo mode
    this._mode = 'demo';
    this._initialized = true;
    
    // Check social mode from URL even in demo mode
    if (isSocialFromURL) {
      getLocaleManager().setSocialMode(true);
    }
    
    this.onModeChange?.(this._mode);
    this.emit('demoMode');
    console.log('[StakeEngine] Running in demo mode');
    
    return true;
  }
  
  // ============================================================================
  // Bet Management
  // ============================================================================
  
  /**
   * Increase bet to next level
   */
  increaseBet(): boolean {
    if (this._currentBetIndex < this._betLevels.length - 1) {
      this._currentBetIndex++;
      this.emit('betChanged', this.currentBet, this.currentBetDisplay);
      return true;
    }
    return false;
  }
  
  /**
   * Decrease bet to previous level
   */
  decreaseBet(): boolean {
    if (this._currentBetIndex > 0) {
      this._currentBetIndex--;
      this.emit('betChanged', this.currentBet, this.currentBetDisplay);
      return true;
    }
    return false;
  }
  
  /**
   * Set bet to specific level
   */
  setBetLevel(index: number): boolean {
    if (index >= 0 && index < this._betLevels.length) {
      this._currentBetIndex = index;
      this.emit('betChanged', this.currentBet, this.currentBetDisplay);
      return true;
    }
    return false;
  }
  
  /**
   * Set bet to specific amount (finds closest level)
   */
  setBetAmount(amount: number): boolean {
    const rgsAmount = toRGSAmount(amount);
    const index = this._betLevels.findIndex(level => level >= rgsAmount);
    if (index !== -1) {
      return this.setBetLevel(index);
    }
    return false;
  }
  
  // ============================================================================
  // Game Actions
  // ============================================================================
  
  /**
   * Start a spin/play round
   */
  async play(mode: string = 'BASE'): Promise<SpinResult> {
    const betAmount = this.currentBet;
    const betDisplay = fromRGSAmount(betAmount);
    
    // Check balance
    if (this._balance < betDisplay) {
      const error = new StakeEngineError('ERR_IPB', 'Insufficient balance');
      this.handleError(error);
      return { success: false, balance: this._balance, error };
    }
    
    if (this.isRGSMode || this.isSocialMode) {
      // RGS/Social mode - call API
      try {
        const response = await this.client!.play(betAmount, mode);
        
        this._balance = fromRGSAmount(response.balance.amount);
        this._currentRound = response.round;
        
        this.emitBalanceUpdate();
        this.emit('playStarted', response.round);
        
        return {
          success: true,
          balance: this._balance,
          round: response.round
        };
        
      } catch (error) {
        this.handleError(error as StakeEngineError);
        return {
          success: false,
          balance: this._balance,
          error: error as StakeEngineError
        };
      }
    } else {
      // Demo mode - simulate locally
      this._balance -= betDisplay;
      this.emitBalanceUpdate();
      this.emit('playStarted', null);
      
      return {
        success: true,
        balance: this._balance
      };
    }
  }
  
  /**
   * End the current round
   */
  async endRound(): Promise<SpinResult> {
    if (this.isRGSMode || this.isSocialMode) {
      try {
        const response = await this.client!.endRound();
        
        this._balance = fromRGSAmount(response.balance.amount);
        this._currentRound = null;
        
        this.emitBalanceUpdate();
        this.emit('roundEnded');
        
        return {
          success: true,
          balance: this._balance
        };
        
      } catch (error) {
        this.handleError(error as StakeEngineError);
        return {
          success: false,
          balance: this._balance,
          error: error as StakeEngineError
        };
      }
    } else {
      // Demo mode - nothing to do
      this.emit('roundEnded');
      return {
        success: true,
        balance: this._balance
      };
    }
  }
  
  /**
   * Add winnings to balance (demo mode only)
   */
  addWinnings(amount: number): void {
    if (this.isDemoMode) {
      this._balance += amount;
      this.emitBalanceUpdate();
    }
    // In RGS mode, balance is updated via endRound
  }
  
  /**
   * Save event for round resumption
   * Automatically includes bet index for restoration
   */
  async saveEvent(event: string): Promise<boolean> {
    if (this.isRGSMode || this.isSocialMode) {
      try {
        // Parse and enhance event with bet index
        let eventData: any = {};
        try {
          eventData = JSON.parse(event);
        } catch (e) {
          eventData = { data: event };
        }
        
        // Always include bet index for restoration
        eventData.betIndex = this._currentBetIndex;
        eventData.betAmount = this.currentBet;
        
        await this.client!.saveEvent(JSON.stringify(eventData));
        console.log('[StakeEngine] Saved event with bet index:', this._currentBetIndex);
        return true;
      } catch (error) {
        console.warn('[StakeEngine] Failed to save event:', error);
        return false;
      }
    }
    return true;
  }
  
  /**
   * Refresh balance from server
   */
  async refreshBalance(): Promise<number> {
    if (this.isRGSMode || this.isSocialMode) {
      try {
        const response = await this.client!.getBalance();
        this._balance = fromRGSAmount(response.balance.amount);
        this.emitBalanceUpdate();
      } catch (error) {
        console.warn('[StakeEngine] Failed to refresh balance:', error);
      }
    }
    return this._balance;
  }
  
  // ============================================================================
  // Helpers
  // ============================================================================
  
  /**
   * Emit balance update event
   */
  private emitBalanceUpdate(): void {
    this.onBalanceUpdate?.(this._balance, this.formattedBalance);
    this.emit('balanceUpdate', this._balance, this.formattedBalance);
  }
  
  /**
   * Handle error
   */
  private handleError(error: StakeEngineError): void {
    this.onError?.(error);
    this.emit('error', error);
    
    // Handle specific errors
    if (error.isInvalidSession()) {
      this.emit('sessionExpired');
    } else if (error.isMaintenanceMode()) {
      this.emit('maintenance');
    } else if (error.isLocationRestricted()) {
      this.emit('locationRestricted');
    } else if (error.isGamblingLimitExceeded()) {
      this.emit('gamblingLimitExceeded');
    }
  }
  
  /**
   * Check jurisdiction restrictions
   */
  isFullscreenAllowed(): boolean {
    return !(this._config?.jurisdiction.disabledFullscreen ?? false);
  }
  
  isTurboAllowed(): boolean {
    return !(this._config?.jurisdiction.disabledTurbo ?? false);
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let _instance: StakeEngineManager | null = null;

/**
 * Get or create the singleton instance
 */
export function getStakeEngineManager(config?: StakeEngineManagerConfig): StakeEngineManager {
  if (!_instance) {
    _instance = new StakeEngineManager(config);
  }
  return _instance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetStakeEngineManager(): void {
  _instance = null;
}
