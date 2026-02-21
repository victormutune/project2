import Phaser from 'phaser';
import * as utils from '../utils';
import { slotConfig } from '../gameConfig.json';
import { getStakeEngineManager, StakeEngineManager } from '../stake/StakeEngineManager';
import type { GameMode } from '../stake/StakeEngineManager';
import { fromRGSAmount } from '../stake/StakeEngineClient';
import { SYMBOL_CONFIGS } from '../slot/SlotSymbol';
import { getLocaleManager, t } from '../locale';

/**
 * SlotUIScene - UI layer for the slot game
 * Matches professional slot game control panel design
 */
export class SlotUIScene extends Phaser.Scene {
  // References
  public gameSceneKey: string = '';
  public gameScene: Phaser.Scene | null = null;
  public stakeManager!: StakeEngineManager;
  
  // UI Container
  public uiContainer!: Phaser.GameObjects.DOMElement;
  
  // Game state
  public balance: number = slotConfig.defaultBalance.value;
  public betAmount: number = slotConfig.defaultBet.value;
  public lastWin: number = 0;
  public isSpinning: boolean = false;
  public isMuted: boolean = false;
  public isTurboMode: boolean = false;
  public isAutoSpin: boolean = false;
  public autoSpinsRemaining: number = 0;
  public isMenuOpen: boolean = false;
  public isPaytableOpen: boolean = false;
  public isBuyBonusOpen: boolean = false;
  
  // Buy Bonus options (base costs at $1 bet)
  public buyBonusOptions = [
    { id: 'bonus_boost', name: 'BONUS BOOST', description: 'Activate to increase 3 times the chance of triggering the Bonus Round', baseCost: 2.00, type: 'activate' },
    { id: 'full_sail', name: 'FULL SAIL SPINS', description: 'Every spin starts with all reels unlocked and a 64x multiplier on each tile', baseCost: 100.00, type: 'activate' },
    { id: 'captains_keyrun', name: "CAPTAIN'S KEYRUN", description: '10 free spins. Multipliers are persistent throughout the game. The Key symbol unlocks the reel it lands on and grants +3 spins.', baseCost: 100.00, type: 'buy' },
    { id: 'jolly_rogers', name: "JOLLY ROGER'S BOUNTY", description: '10 free spins. Multipliers are persistent throughout the game and start at 2x. The Key symbol unlocks the reel it lands on and grants +3 spins.', baseCost: 500.00, type: 'buy' }
  ];
  
  // Symbol image URLs (loaded from asset pack)
  public symbolImageUrls: Record<string, string> = {
    'symbol_captain_band': 'https://cdn-game-mcp.gambo.ai/44b9bb62-2177-41f7-be06-e6bacf6dda21/uploads/44b9bb62-2177-41f7-be06-e6bacf6dda21.png',
    'symbol_whistle': 'https://cdn-game-mcp.gambo.ai/829d3398-df45-4c8a-bf05-8d7e0d933921/uploads/829d3398-df45-4c8a-bf05-8d7e0d933921.png',
    'symbol_yellow_card': 'https://cdn-game-mcp.gambo.ai/fb31718c-4bb1-4616-a1bc-857abe7cb743/uploads/fb31718c-4bb1-4616-a1bc-857abe7cb743.png',
    'symbol_boot': 'https://cdn-game-mcp.gambo.ai/5185f23c-d174-4db4-b611-cb370a32872a/uploads/5185f23c-d174-4db4-b611-cb370a32872a.png',
    'symbol_flag': 'https://cdn-game-mcp.gambo.ai/8e49f32c-f1b4-458c-855a-d5e2ad4ead48/uploads/8e49f32c-f1b4-458c-855a-d5e2ad4ead48.png',
    'symbol_trophy': 'https://cdn-game-mcp.gambo.ai/96b94036-1be2-4860-9020-d4fb4e627e41/uploads/96b94036-1be2-4860-9020-d4fb4e627e41.png',
    'symbol_A': 'https://cdn-game-mcp.gambo.ai/ff8a2dde-5cd5-4e16-97ee-58c7a3b4c908/uploads/ff8a2dde-5cd5-4e16-97ee-58c7a3b4c908.png',
    'symbol_K': 'https://cdn-game-mcp.gambo.ai/ded149bc-e07f-4269-9b70-5331decb7de4/uploads/ded149bc-e07f-4269-9b70-5331decb7de4.png',
    'symbol_Q': 'https://cdn-game-mcp.gambo.ai/b0ad51ef-7e8d-4dfd-b69f-6c672161e82a/uploads/b0ad51ef-7e8d-4dfd-b69f-6c672161e82a.png',
    'symbol_J': 'https://cdn-game-mcp.gambo.ai/d59501b4-0f52-4622-8a53-c44b04b911d0/uploads/d59501b4-0f52-4622-8a53-c44b04b911d0.png',
    'symbol_football': 'https://cdn-game-mcp.gambo.ai/c1b7eae8-45f1-49d1-92ba-1f58b5ed2666/uploads/c1b7eae8-45f1-49d1-92ba-1f58b5ed2666.png'
  };
  
  // Bet options (will be populated from Stake Engine config)
  public betLevels: number[] = [];
  public currentBetIndex: number = 0;
  
  // Auto spin options
  public autoSpinOptions: number[] = [10, 25, 50, 100];

  constructor() {
    super({ key: 'SlotUIScene' });
  }

  init(data: { gameSceneKey?: string; balance?: number; betAmount?: number; stakeManager?: StakeEngineManager }): void {
    this.gameSceneKey = data.gameSceneKey || '';
    
    // Get Stake Engine Manager
    this.stakeManager = data.stakeManager || getStakeEngineManager();
    
    // Get values from manager
    this.balance = this.stakeManager.balance;
    this.betLevels = this.stakeManager.betLevels.map(fromRGSAmount);
    this.currentBetIndex = this.stakeManager.currentBetIndex;
    this.betAmount = this.betLevels[this.currentBetIndex] || 1;
  }

  create(): void {
    // Get reference to game scene
    this.gameScene = this.scene.get(this.gameSceneKey);
    
    // Create DOM UI
    this.createDOMUI();
    
    // Setup event listeners from game scene
    this.setupGameEventListeners();
    
    // Setup Stake Engine listeners
    this.setupStakeEngineListeners();
    
    // Cleanup on shutdown
    this.events.once('shutdown', this.cleanup, this);
  }

  /**
   * Get currency symbol
   */
  getCurrencySymbol(): string {
    const currency = this.stakeManager.currency;
    const symbols: Record<string, string> = {
      'USD': '$', 'EUR': '€', 'GBP': '£', 'XGC': 'GC', 'XSC': 'SC'
    };
    return symbols[currency] || '$';
  }

  /**
   * Format currency value
   */
  formatCurrency(value: number): string {
    const symbol = this.getCurrencySymbol();
    return `${symbol}${value.toFixed(2)}`;
  }

  /**
   * Get symbol image URL
   */
  getSymbolImageUrl(key: string): string {
    return this.symbolImageUrls[key] || '';
  }

  /**
   * Format payout value based on current bet
   */
  formatPayout(baseValue: number): string {
    const scaledValue = baseValue * this.betAmount;
    return this.formatCurrency(scaledValue);
  }

  /**
   * Generate paytable HTML with symbol images - values scale with bet
   */
  generatePaytableHTML(): string {
    let highPayingRows = '';
    let lowPayingRows = '';
    
    // Separate high and low paying symbols
    const highPayingSymbols = SYMBOL_CONFIGS.filter(s => s.isHighPaying);
    const lowPayingSymbols = SYMBOL_CONFIGS.filter(s => !s.isHighPaying);
    
    // Sort high paying by 12+ payout (highest first)
    highPayingSymbols.sort((a, b) => b.payouts[12] - a.payouts[12]);
    
    // Generate high paying symbol rows
    for (const symbol of highPayingSymbols) {
      const imgUrl = this.getSymbolImageUrl(symbol.key);
      highPayingRows += `
        <tr class="border-b border-gray-700/50">
          <td class="py-3 px-2">
            <div class="flex items-center gap-2">
              <img src="${imgUrl}" alt="${symbol.name}" class="w-12 h-12 object-contain rounded" style="background: rgba(0,0,0,0.3);" />
            </div>
          </td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[5]}">${this.formatPayout(symbol.payouts[5])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[6]}">${this.formatPayout(symbol.payouts[6])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[7]}">${this.formatPayout(symbol.payouts[7])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[8]}">${this.formatPayout(symbol.payouts[8])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[10]}">${this.formatPayout(symbol.payouts[10])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[12]}">${this.formatPayout(symbol.payouts[12])}</td>
        </tr>
      `;
    }
    
    // Generate low paying symbol rows
    for (const symbol of lowPayingSymbols) {
      const imgUrl = this.getSymbolImageUrl(symbol.key);
      lowPayingRows += `
        <tr class="border-b border-gray-700/50">
          <td class="py-3 px-2">
            <div class="flex items-center gap-2">
              <img src="${imgUrl}" alt="${symbol.name}" class="w-12 h-12 object-contain rounded" style="background: rgba(0,0,0,0.3);" />
            </div>
          </td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[5]}">${this.formatPayout(symbol.payouts[5])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[6]}">${this.formatPayout(symbol.payouts[6])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[7]}">${this.formatPayout(symbol.payouts[7])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[8]}">${this.formatPayout(symbol.payouts[8])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[10]}">${this.formatPayout(symbol.payouts[10])}</td>
          <td class="py-3 px-1 text-center text-green-400 text-xs paytable-value" data-base="${symbol.payouts[12]}">${this.formatPayout(symbol.payouts[12])}</td>
        </tr>
      `;
    }
    
    return `
      <!-- High Paying Symbols Section -->
      <tr>
        <td colspan="7" class="pt-2 pb-1">
          <span class="text-yellow-400 text-sm font-bold">High Paying Symbols</span>
        </td>
      </tr>
      ${highPayingRows}
      
      <!-- Low Paying Symbols Section -->
      <tr>
        <td colspan="7" class="pt-4 pb-1">
          <span class="text-gray-400 text-sm font-bold">Low Paying Symbols</span>
        </td>
      </tr>
      ${lowPayingRows}
    `;
  }

  /**
   * Generate Buy Bonus panel HTML
   */
  generateBuyBonusHTML(): string {
    const locale = getLocaleManager();
    const isSocialMode = locale.getIsSocialMode();
    const buyLabel = isSocialMode ? 'PLAY' : 'BUY';
    
    return this.buyBonusOptions.map(bonus => {
      const cost = bonus.baseCost * this.betAmount;
      const isActivate = bonus.type === 'activate';
      // Replace restricted terms in description for social mode
      const description = locale.replaceTerms(bonus.description);
      
      return `
        <div class="flex flex-col rounded-lg overflow-hidden" style="background: #1a1a2e; border: 1px solid #333;">
          <div class="p-3 text-center flex-1">
            <div class="text-white text-sm font-bold mb-2">${bonus.name}</div>
            <div class="w-16 h-16 mx-auto mb-2 rounded-lg flex items-center justify-center" style="background: linear-gradient(135deg, #2d1f4e 0%, #1a1a2e 100%);">
              ${bonus.id === 'bonus_boost' ? `
                <svg class="w-10 h-10 text-yellow-400" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
              ` : bonus.id === 'full_sail' ? `
                <div class="text-purple-400 text-2xl font-bold">64x</div>
              ` : `
                <svg class="w-10 h-10 text-yellow-500" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 6h-2.18c.11-.31.18-.65.18-1a2.996 2.996 0 00-5.5-1.65l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z"/>
                </svg>
              `}
            </div>
            <p class="text-gray-400 text-[10px] leading-tight mb-3" style="min-height: 48px;">${description}</p>
            <div class="text-white text-lg font-bold mb-2 buy-bonus-cost" data-base="${bonus.baseCost}">${this.formatCurrency(cost)}</div>
          </div>
          <button class="buy-bonus-btn w-full py-2 font-bold text-sm transition-colors ${isActivate ? 'bg-yellow-500 hover:bg-yellow-400 text-black' : 'bg-green-500 hover:bg-green-400 text-white'}" data-bonus-id="${bonus.id}">
            ${isActivate ? 'ACTIVATE' : buyLabel}
          </button>
        </div>
      `;
    }).join('');
  }

  createDOMUI(): void {
    const currencySymbol = this.getCurrencySymbol();
    const isSocialCasino = this.stakeManager.isSocialCasino;
    const isTurboAllowed = this.stakeManager.isTurboAllowed();
    const locale = getLocaleManager();
    const isSocialMode = locale.getIsSocialMode() || isSocialCasino;
    
    // Update locale manager if social casino
    if (isSocialCasino) {
      locale.setSocialMode(true);
    }
    
    // Get localized terms
    const betLabel = t('bet');
    const balanceLabel = isSocialMode ? t('balance') : t('demoBalance');
    const autoSpinsLabel = t('autoSpins');
    const payTableLabel = t('payTable');
    const buyBonusLabel = t('buyBonus');
    const buyBonusPanelTitle = t('buyBonusPanelTitle');
    const activateButtonLabel = t('activateButton');
    const buyButtonLabel = isSocialMode ? 'PLAY' : t('buyButton');
    
    // Grid is at center (576, 364), 6 cols x 5 rows with 80px symbols = 480x400
    // Grid center Y = 364, grid half-height = 200, frame adds 50px padding
    // Frame bottom = 364 + 200 + 50 = 614
    // Position control panel at bottom of screen with some margin
    
    const uiHTML = `
      <div id="slot-ui-container" class="absolute top-0 left-0 w-full h-full pointer-events-none z-[1000]" style="font-family: 'SupercellMagic', sans-serif;">
        
        <!-- Win Display (center top, shown on wins) -->
        <div class="absolute top-4 left-0 right-0 flex justify-center pointer-events-none">
          <div id="win-panel" class="opacity-0 transition-opacity duration-300 pointer-events-none">
            <div class="bg-gradient-to-r from-yellow-600 via-yellow-400 to-yellow-600 px-10 py-3 rounded-xl shadow-lg" style="box-shadow: 0 0 30px rgba(250, 204, 21, 0.5);">
              <div class="text-center">
                <div class="text-yellow-900 text-xs uppercase tracking-wider">WIN</div>
                <div id="win-display" class="text-yellow-900 text-3xl font-bold" style="text-shadow: 1px 1px 2px rgba(255,255,255,0.5);">
                  ${currencySymbol}0.00
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Control Panel - Positioned at the bottom of the screen -->
        <div class="absolute left-0 right-0 pointer-events-auto flex justify-center" style="bottom: 20px;">
          <!-- Main control bar - dark bluish background -->
          <div class="flex items-center justify-between px-6 py-3 rounded-xl" style="background: linear-gradient(to bottom, #2a3f5f 0%, #1e3050 50%, #162540 100%); min-width: 620px; box-shadow: 0 4px 15px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1);">
            
            <!-- Left: Buy Bonus Button + Balance -->
            <div class="flex items-center gap-3">
              <!-- Buy Bonus Button - Large golden circle on the left -->
              <button id="buy-bonus-btn" class="w-14 h-14 rounded-full flex flex-col items-center justify-center transition-all hover:scale-105 active:scale-95" style="background: radial-gradient(circle at 30% 30%, #fcd34d 0%, #f59e0b 40%, #b45309 100%); box-shadow: 0 4px 12px rgba(0,0,0,0.4), inset 0 2px 4px rgba(255,255,255,0.5), 0 0 0 3px rgba(0,0,0,0.3);">
                <span class="text-[8px] font-bold text-amber-900 leading-none">${isSocialMode ? 'GET' : 'BUY'}</span>
                <span class="text-[8px] font-bold text-amber-900 leading-none">BONUS</span>
              </button>
              
              <!-- Balance Display -->
              <div class="text-left px-4 py-2 rounded-lg" style="background: linear-gradient(to bottom, #1a2a40 0%, #0f1a28 100%); border: 1px solid rgba(255,255,255,0.1);">
                <div class="text-gray-400 text-[10px] uppercase tracking-wider font-bold">${balanceLabel}</div>
                <div id="balance-display" class="text-white text-xl font-bold" style="text-shadow: 1px 1px 2px rgba(0,0,0,0.8);">
                  ${this.formatCurrency(this.balance)}
                </div>
              </div>
            </div>

            <!-- Center: Play/Bet Controls -->
            <div class="flex items-center gap-1">
              <!-- Play/Bet Display Box -->
              <div class="px-5 py-2 rounded-lg min-w-[100px] text-center border-2 border-cyan-500/60" style="background: linear-gradient(to bottom, #1a2a40 0%, #0f1a28 100%);">
                <div class="text-cyan-400 text-[10px] uppercase tracking-wider font-bold">${betLabel}</div>
                <div id="bet-display" class="text-white text-lg font-bold">
                  ${this.formatCurrency(this.betAmount)}
                </div>
              </div>
              
              <!-- Bet Up/Down Buttons (vertical stack) -->
              <div class="flex flex-col gap-1">
                <!-- Bet Up Button -->
                <button id="bet-up-btn" class="w-7 h-7 flex items-center justify-center rounded transition-colors text-white text-sm font-bold hover:bg-white/20" style="background: rgba(255,255,255,0.1);">
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                    <path d="M18 15l-6-6-6 6"/>
                  </svg>
                </button>
                
                <!-- Bet Down Button -->
                <button id="bet-down-btn" class="w-7 h-7 flex items-center justify-center rounded transition-colors text-white text-sm font-bold hover:bg-white/20" style="background: rgba(255,255,255,0.1);">
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Right: Spin, Auto, Turbo, Menu -->
            <div class="flex items-center gap-2">
              <!-- Spin Button - Large white circular -->
              <button id="spin-btn" class="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed" style="background: radial-gradient(circle at 30% 30%, #ffffff 0%, #e8e8e8 40%, #c0c0c0 100%); box-shadow: 0 4px 12px rgba(0,0,0,0.4), inset 0 2px 4px rgba(255,255,255,0.9), 0 0 0 3px rgba(0,0,0,0.3);">
                <svg id="spin-icon" class="w-7 h-7 text-gray-800" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                  <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span id="spin-text" class="hidden text-gray-800 text-xs font-bold">STOP</span>
              </button>
              
              <!-- Auto Spin Button - Small circle with clock -->
              <button id="auto-spin-btn" class="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95" style="background: radial-gradient(circle at 30% 30%, #4a5568 0%, #2d3748 100%); box-shadow: 0 2px 6px rgba(0,0,0,0.4), 0 0 0 2px rgba(0,0,0,0.2);">
                <svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="9"/>
                  <path d="M12 7v5l3 3"/>
                </svg>
              </button>
              
              <!-- Turbo Mode Button - Small circle with lightning -->
              ${isTurboAllowed ? `
              <button id="turbo-btn" class="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95" style="background: radial-gradient(circle at 30% 30%, #4a5568 0%, #2d3748 100%); box-shadow: 0 2px 6px rgba(0,0,0,0.4), 0 0 0 2px rgba(0,0,0,0.2);">
                <svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                </svg>
              </button>
              ` : ''}
              
              <!-- Hamburger Menu Button -->
              <button id="menu-btn" class="w-10 h-10 flex flex-col items-center justify-center gap-1 rounded-lg hover:bg-white/10 transition-colors" style="background: rgba(255,255,255,0.1);">
                <div class="w-5 h-0.5 bg-gray-300 rounded-full"></div>
                <div class="w-5 h-0.5 bg-gray-300 rounded-full"></div>
                <div class="w-5 h-0.5 bg-gray-300 rounded-full"></div>
              </button>
            </div>
          </div>
        </div>

        <!-- Hamburger Menu Panel (hidden by default) -->
        <div id="menu-panel" class="absolute top-0 left-0 w-64 h-full transform -translate-x-full transition-transform duration-300 pointer-events-auto z-[2000] flex flex-col" style="background: linear-gradient(to bottom, #1e3050 0%, #162540 100%);">
          <div class="p-4 border-b border-cyan-500/30">
            <div class="flex items-center justify-between">
              <span class="text-white text-lg font-bold">Menu</span>
              <button id="menu-close-btn" class="w-8 h-8 flex items-center justify-center text-white hover:bg-white/10 rounded">
                ✕
              </button>
            </div>
          </div>
          
          <div class="flex-1 p-4 space-y-3">
            <!-- Sound Toggle -->
            <button id="sound-toggle-btn" class="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/10 transition-colors" style="background: rgba(255,255,255,0.05);">
              <svg id="sound-icon" class="w-6 h-6 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z"/>
                <path id="sound-waves" d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14"/>
              </svg>
              <span id="sound-label" class="text-white">Sound: ON</span>
            </button>
            
            <!-- Paytable Button -->
            <button id="paytable-btn" class="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/10 transition-colors" style="background: rgba(255,255,255,0.05);">
              <svg class="w-6 h-6 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <path d="M3 9h18M9 21V9"/>
              </svg>
              <span class="text-white">${payTableLabel}</span>
            </button>
          </div>
          
          <!-- Social Casino Disclaimer -->
          ${isSocialCasino ? `
          <div class="p-4 border-t border-cyan-500/30">
            <span class="text-gray-400 text-[10px]">For entertainment only. No real money.</span>
          </div>
          ` : ''}
        </div>

        <!-- Menu Backdrop -->
        <div id="menu-backdrop" class="absolute inset-0 bg-black/50 opacity-0 pointer-events-none transition-opacity duration-300 z-[1999]"></div>

        <!-- Auto Spin Selection Panel -->
        <div id="auto-spin-panel" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 opacity-0 pointer-events-none transition-opacity duration-200 z-[2000]" style="background: linear-gradient(to bottom, #1e3050 0%, #162540 100%); border: 2px solid rgba(6, 182, 212, 0.3);">
          <div class="text-white text-lg font-bold mb-4 text-center">${autoSpinsLabel}</div>
          <div class="grid grid-cols-2 gap-3">
            ${this.autoSpinOptions.map(count => `
              <button class="auto-spin-option px-6 py-3 rounded-lg text-white font-bold transition-colors hover:bg-cyan-600/30" data-count="${count}" style="background: rgba(255,255,255,0.1);">
                ${count}
              </button>
            `).join('')}
          </div>
          <button id="auto-spin-cancel" class="w-full mt-4 px-6 py-2 bg-red-600 hover:bg-red-500 rounded-lg text-white font-bold transition-colors">
            Cancel
          </button>
        </div>

        <!-- Paytable Panel -->
        <div id="paytable-panel" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 opacity-0 pointer-events-none transition-opacity duration-200 z-[2000] max-h-[85%] overflow-y-auto" style="width: 580px; background: linear-gradient(to bottom, #1e3050 0%, #162540 100%); border: 2px solid rgba(6, 182, 212, 0.3);">
          <div class="flex items-center justify-between mb-4">
            <span class="text-white text-xl font-bold">${payTableLabel}</span>
            <button id="paytable-close-btn" class="w-8 h-8 flex items-center justify-center text-white hover:bg-white/10 rounded">
              ✕
            </button>
          </div>
          
          <div class="text-gray-400 text-xs mb-4">
            ${isSocialMode 
              ? 'Cluster wins require 5+ adjacent matching symbols. Values shown are multiplied by your play amount.'
              : 'Cluster pays require 5+ adjacent matching symbols. Values shown are multiplied by your bet.'}
          </div>
          
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-cyan-500/30 text-cyan-400 text-xs">
                <th class="py-2 px-1 text-left">Symbol</th>
                <th class="py-2 px-1 text-center">5</th>
                <th class="py-2 px-1 text-center">6</th>
                <th class="py-2 px-1 text-center">7</th>
                <th class="py-2 px-1 text-center">8-9</th>
                <th class="py-2 px-1 text-center">10-11</th>
                <th class="py-2 px-1 text-center">12+</th>
              </tr>
            </thead>
            <tbody>
              ${this.generatePaytableHTML()}
            </tbody>
          </table>
        </div>

        <!-- Buy Bonus Panel -->
        <div id="buy-bonus-panel" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 rounded-xl p-4 opacity-0 pointer-events-none transition-opacity duration-200 z-[2000]" style="width: 750px; background: linear-gradient(to bottom, #0f0f1a 0%, #1a1a2e 100%); border: 2px solid #333;">
          <div class="flex items-center justify-between mb-4">
            <span class="text-white text-xl font-bold">${buyBonusPanelTitle}</span>
            <button id="buy-bonus-close-btn" class="w-8 h-8 flex items-center justify-center text-white hover:bg-white/10 rounded">
              ✕
            </button>
          </div>
          
          <div class="grid grid-cols-4 gap-3" id="buy-bonus-options">
            ${this.generateBuyBonusHTML()}
          </div>
        </div>

        <!-- Auto Spin Counter (shown during auto spin) -->
        <div id="auto-spin-counter" class="absolute top-4 right-4 px-4 py-2 rounded-lg opacity-0 pointer-events-none transition-opacity duration-200 z-[1500]" style="background: linear-gradient(to bottom, #1e3050 0%, #162540 100%);">
          <div class="text-cyan-400 text-[10px] uppercase">${autoSpinsLabel}</div>
          <div id="auto-spin-remaining" class="text-yellow-400 text-xl font-bold text-center">0</div>
        </div>

        <!-- Error Message Panel -->
        <div id="error-panel" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 transition-opacity duration-300 z-[2000]">
          <div class="bg-red-600 px-8 py-4 rounded-xl shadow-lg">
            <div id="error-message" class="text-white text-lg font-bold text-center">
              Error message
            </div>
          </div>
        </div>

        <!-- Connection Error Overlay (full screen blocking) -->
        <div id="connection-error-overlay" class="absolute inset-0 flex items-center justify-center opacity-0 pointer-events-none transition-opacity duration-300 z-[3000]" style="background: rgba(0,0,0,0.9);">
          <div class="text-center p-8 rounded-xl max-w-md" style="background: linear-gradient(to bottom, #1e3050 0%, #162540 100%); border: 2px solid rgba(239, 68, 68, 0.5);">
            <svg class="w-16 h-16 mx-auto mb-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <h2 class="text-white text-xl font-bold mb-2">Connection Error</h2>
            <p id="connection-error-message" class="text-gray-400 text-sm mb-4">
              Unable to connect to the game server. Please check your connection and try again.
            </p>
            <button id="retry-connection-btn" class="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-white font-bold transition-colors">
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    `;

    this.uiContainer = utils.initUIDom(this, uiHTML);
    
    // Setup button click handlers
    this.setupButtonHandlers();
  }

  /**
   * Safe sound play helper - checks if sound exists before playing
   */
  playSoundSafe(key: string, config?: Phaser.Types.Sound.SoundConfig): void {
    try {
      if (this.cache.audio.exists(key)) {
        this.sound.play(key, config);
      }
    } catch (e) {
      console.warn(`[SlotUI] Failed to play sound "${key}":`, e);
    }
  }

  setupButtonHandlers(): void {
    // Spin button
    const spinBtn = document.getElementById('spin-btn');
    spinBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.isSpinning) {
        this.playSoundSafe('button_click', { volume: 0.3 });
        this.handleSpin();
      }
    });
    
    // Bet controls
    document.getElementById('bet-down-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.isSpinning) {
        this.playSoundSafe('button_click', { volume: 0.3 });
        this.decreaseBet();
      }
    });
    
    document.getElementById('bet-up-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.isSpinning) {
        this.playSoundSafe('button_click', { volume: 0.3 });
        this.increaseBet();
      }
    });
    
    // Menu button
    document.getElementById('menu-btn')?.addEventListener('click', () => {
      this.toggleMenu(true);
    });
    
    document.getElementById('menu-close-btn')?.addEventListener('click', () => {
      this.toggleMenu(false);
    });
    
    document.getElementById('menu-backdrop')?.addEventListener('click', () => {
      this.toggleMenu(false);
    });
    
    // Sound toggle
    document.getElementById('sound-toggle-btn')?.addEventListener('click', () => {
      this.toggleSound();
    });
    
    // Paytable
    document.getElementById('paytable-btn')?.addEventListener('click', () => {
      this.toggleMenu(false);
      this.togglePaytable(true);
    });
    
    document.getElementById('paytable-close-btn')?.addEventListener('click', () => {
      this.togglePaytable(false);
    });
    
    // Auto spin
    document.getElementById('auto-spin-btn')?.addEventListener('click', () => {
      if (this.isAutoSpin) {
        this.stopAutoSpin();
      } else {
        this.showAutoSpinPanel(true);
      }
    });
    
    document.querySelectorAll('.auto-spin-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const count = parseInt((e.target as HTMLElement).dataset.count || '0');
        this.startAutoSpin(count);
        this.showAutoSpinPanel(false);
      });
    });
    
    document.getElementById('auto-spin-cancel')?.addEventListener('click', () => {
      this.showAutoSpinPanel(false);
    });
    
    // Turbo mode
    document.getElementById('turbo-btn')?.addEventListener('click', () => {
      this.toggleTurboMode();
    });
    
    // Buy Bonus
    document.getElementById('buy-bonus-btn')?.addEventListener('click', () => {
      this.toggleBuyBonus(true);
    });
    
    document.getElementById('buy-bonus-close-btn')?.addEventListener('click', () => {
      this.toggleBuyBonus(false);
    });
    
    // Buy Bonus option buttons
    document.querySelectorAll('.buy-bonus-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const bonusId = (e.target as HTMLElement).dataset.bonusId;
        if (bonusId) {
          this.handleBuyBonus(bonusId);
        }
      });
    });
    
    // Keyboard handler for spacebar spin
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (!this.isSpinning) {
        this.handleSpin();
      }
    });
  }

  setupGameEventListeners(): void {
    if (!this.gameScene) return;
    
    // Listen for balance updates
    this.gameScene.events.on('balanceUpdate', (newBalance: number) => {
      this.balance = newBalance;
      this.updateBalanceDisplay();
    });
    
    // Listen for spin started
    this.gameScene.events.on('spinStarted', () => {
      this.isSpinning = true;
      this.setSpinningState(true);
      this.hideWinPanel();
    });
    
    // Listen for spin complete
    this.gameScene.events.on('spinComplete', (winAmount: number) => {
      this.isSpinning = false;
      this.lastWin = winAmount;
      this.setSpinningState(false);
      
      if (winAmount > 0) {
        this.showWin(winAmount);
      }
      
      // Handle auto spin
      if (this.isAutoSpin && this.autoSpinsRemaining > 0) {
        this.autoSpinsRemaining--;
        this.updateAutoSpinCounter();
        
        if (this.autoSpinsRemaining > 0) {
          // Continue auto spin with delay
          this.time.delayedCall(this.isTurboMode ? 300 : 1000, () => {
            if (this.isAutoSpin) {
              this.handleSpin();
            }
          });
        } else {
          this.stopAutoSpin();
        }
      }
    });
    
    // Listen for insufficient balance
    this.gameScene.events.on('insufficientBalance', () => {
      this.showInsufficientBalance();
      this.stopAutoSpin();
    });
    
    // Listen for error messages
    this.gameScene.events.on('showError', (message: string) => {
      this.showErrorMessage(message);
    });
  }

  setupStakeEngineListeners(): void {
    // Balance updates from Stake Engine
    this.stakeManager.on('balanceUpdate', (balance: number) => {
      this.balance = balance;
      this.updateBalanceDisplay();
    });
    
    // Bet changes from Stake Engine
    this.stakeManager.on('betChanged', () => {
      this.currentBetIndex = this.stakeManager.currentBetIndex;
      this.betAmount = this.stakeManager.currentBetDisplay;
      this.updateBetDisplay();
    });
    
    // Handle connection/network errors
    this.stakeManager.on('error', (error: any) => {
      if (error.code === 'ERR_NETWORK') {
        this.showConnectionError('Unable to connect to the game server. Please check your connection.');
      }
    });
    
    // Handle session expiry
    this.stakeManager.on('sessionExpired', () => {
      this.showConnectionError('Your session has expired. Please refresh the page to continue.');
    });
    
    // Handle maintenance mode
    this.stakeManager.on('maintenance', () => {
      this.showConnectionError('The server is currently under maintenance. Please try again later.');
    });
    
    // Handle location restrictions
    this.stakeManager.on('locationRestricted', () => {
      this.showConnectionError('This game is not available in your location.');
    });
  }

  // ============================================================================
  // UI Actions
  // ============================================================================

  handleSpin(): void {
    if (this.gameScene) {
      this.gameScene.events.emit('startSpin');
    }
  }

  increaseBet(): void {
    if (this.stakeManager.increaseBet()) {
      this.currentBetIndex = this.stakeManager.currentBetIndex;
      this.betAmount = this.stakeManager.currentBetDisplay;
      this.updateBetDisplay();
      
      if (this.gameScene) {
        this.gameScene.events.emit('updateBet', this.betAmount);
      }
    }
  }

  decreaseBet(): void {
    if (this.stakeManager.decreaseBet()) {
      this.currentBetIndex = this.stakeManager.currentBetIndex;
      this.betAmount = this.stakeManager.currentBetDisplay;
      this.updateBetDisplay();
      
      if (this.gameScene) {
        this.gameScene.events.emit('updateBet', this.betAmount);
      }
    }
  }

  toggleMenu(open: boolean): void {
    this.isMenuOpen = open;
    const menuPanel = document.getElementById('menu-panel');
    const menuBackdrop = document.getElementById('menu-backdrop');
    
    if (menuPanel) {
      menuPanel.style.transform = open ? 'translateX(0)' : 'translateX(-100%)';
    }
    if (menuBackdrop) {
      menuBackdrop.style.opacity = open ? '1' : '0';
      menuBackdrop.style.pointerEvents = open ? 'auto' : 'none';
    }
  }

  toggleSound(): void {
    this.isMuted = !this.isMuted;
    this.sound.mute = this.isMuted;
    
    const soundLabel = document.getElementById('sound-label');
    const soundWaves = document.getElementById('sound-waves');
    
    if (soundLabel) {
      soundLabel.textContent = this.isMuted ? 'Sound: OFF' : 'Sound: ON';
    }
    if (soundWaves) {
      soundWaves.style.display = this.isMuted ? 'none' : 'block';
    }
  }

  togglePaytable(open: boolean): void {
    this.isPaytableOpen = open;
    const paytablePanel = document.getElementById('paytable-panel');
    
    if (paytablePanel) {
      paytablePanel.style.opacity = open ? '1' : '0';
      paytablePanel.style.pointerEvents = open ? 'auto' : 'none';
    }
  }

  toggleBuyBonus(open: boolean): void {
    this.isBuyBonusOpen = open;
    const buyBonusPanel = document.getElementById('buy-bonus-panel');
    
    if (buyBonusPanel) {
      buyBonusPanel.style.opacity = open ? '1' : '0';
      buyBonusPanel.style.pointerEvents = open ? 'auto' : 'none';
      
      // Update costs when opening
      if (open) {
        this.updateBuyBonusCosts();
      }
    }
  }

  handleBuyBonus(bonusId: string): void {
    const bonus = this.buyBonusOptions.find(b => b.id === bonusId);
    if (!bonus) return;
    
    const cost = bonus.baseCost * this.betAmount;
    
    // Check if player has enough balance
    if (this.balance < cost) {
      this.showErrorMessage('Insufficient balance for this bonus!');
      return;
    }
    
    // Close the panel
    this.toggleBuyBonus(false);
    
    // Emit event to game scene for handling
    if (this.gameScene) {
      this.gameScene.events.emit('buyBonus', { bonusId, cost });
    }
    
    // For now, just show a message (actual implementation would trigger bonus mode)
    this.showErrorMessage(`${bonus.name} activated! Cost: ${this.formatCurrency(cost)}`);
  }

  updateBuyBonusCosts(): void {
    document.querySelectorAll('.buy-bonus-cost').forEach(el => {
      const baseValue = parseFloat((el as HTMLElement).dataset.base || '0');
      const scaledValue = baseValue * this.betAmount;
      el.textContent = this.formatCurrency(scaledValue);
    });
  }

  toggleTurboMode(): void {
    this.isTurboMode = !this.isTurboMode;
    const turboBtn = document.getElementById('turbo-btn');
    
    if (turboBtn) {
      turboBtn.style.background = this.isTurboMode 
        ? 'radial-gradient(circle at 30% 30%, #fbbf24 0%, #b45309 100%)'
        : 'radial-gradient(circle at 30% 30%, #4a5568 0%, #2d3748 100%)';
    }
    
    // Notify game scene
    if (this.gameScene) {
      this.gameScene.events.emit('turboModeChanged', this.isTurboMode);
    }
  }

  showAutoSpinPanel(show: boolean): void {
    const panel = document.getElementById('auto-spin-panel');
    if (panel) {
      panel.style.opacity = show ? '1' : '0';
      panel.style.pointerEvents = show ? 'auto' : 'none';
    }
  }

  startAutoSpin(count: number): void {
    this.isAutoSpin = true;
    this.autoSpinsRemaining = count;
    this.updateAutoSpinCounter();
    
    const autoBtn = document.getElementById('auto-spin-btn');
    const counter = document.getElementById('auto-spin-counter');
    
    if (autoBtn) {
      autoBtn.style.background = 'radial-gradient(circle at 30% 30%, #22c55e 0%, #15803d 100%)';
    }
    if (counter) {
      counter.style.opacity = '1';
    }
    
    // Start first spin
    this.handleSpin();
  }

  stopAutoSpin(): void {
    this.isAutoSpin = false;
    this.autoSpinsRemaining = 0;
    
    const autoBtn = document.getElementById('auto-spin-btn');
    const counter = document.getElementById('auto-spin-counter');
    
    if (autoBtn) {
      autoBtn.style.background = 'radial-gradient(circle at 30% 30%, #4a5568 0%, #2d3748 100%)';
    }
    if (counter) {
      counter.style.opacity = '0';
    }
  }

  updateAutoSpinCounter(): void {
    const remaining = document.getElementById('auto-spin-remaining');
    if (remaining) {
      remaining.textContent = this.autoSpinsRemaining.toString();
    }
  }

  // ============================================================================
  // UI Updates
  // ============================================================================

  updateBalanceDisplay(): void {
    const balanceDisplay = document.getElementById('balance-display');
    if (balanceDisplay) {
      balanceDisplay.textContent = this.formatCurrency(this.balance);
    }
  }

  updateBetDisplay(): void {
    const betDisplay = document.getElementById('bet-display');
    if (betDisplay) {
      betDisplay.textContent = this.formatCurrency(this.betAmount);
    }
    
    // Update paytable values if open
    this.updatePaytableValues();
    
    // Update buy bonus costs if open
    this.updateBuyBonusCosts();
  }

  updatePaytableValues(): void {
    document.querySelectorAll('.paytable-value').forEach(el => {
      const baseValue = parseFloat((el as HTMLElement).dataset.base || '0');
      const scaledValue = baseValue * this.betAmount;
      el.textContent = this.formatCurrency(scaledValue);
    });
  }

  setSpinningState(spinning: boolean): void {
    const spinBtn = document.getElementById('spin-btn') as HTMLButtonElement;
    const spinIcon = document.getElementById('spin-icon');
    const spinText = document.getElementById('spin-text');
    const betDownBtn = document.getElementById('bet-down-btn') as HTMLButtonElement;
    const betUpBtn = document.getElementById('bet-up-btn') as HTMLButtonElement;
    
    if (spinBtn) {
      spinBtn.disabled = spinning;
    }
    if (spinIcon) {
      spinIcon.classList.toggle('hidden', spinning);
      spinIcon.classList.toggle('animate-spin', spinning);
    }
    if (spinText) {
      spinText.classList.toggle('hidden', !spinning);
    }
    if (betDownBtn) {
      betDownBtn.disabled = spinning;
      betDownBtn.style.opacity = spinning ? '0.5' : '1';
    }
    if (betUpBtn) {
      betUpBtn.disabled = spinning;
      betUpBtn.style.opacity = spinning ? '0.5' : '1';
    }
  }

  showWin(amount: number): void {
    const winPanel = document.getElementById('win-panel');
    const winDisplay = document.getElementById('win-display');
    
    if (winPanel && winDisplay) {
      winDisplay.textContent = this.formatCurrency(amount);
      winPanel.style.opacity = '1';
      
      // Animate win counter
      this.animateWinCounter(amount);
    }
  }

  animateWinCounter(finalAmount: number): void {
    const winDisplay = document.getElementById('win-display');
    if (!winDisplay) return;
    
    let currentValue = 0;
    const increment = finalAmount / 20;
    const interval = 50;
    
    const counter = setInterval(() => {
      currentValue += increment;
      if (currentValue >= finalAmount) {
        currentValue = finalAmount;
        clearInterval(counter);
      }
      winDisplay.textContent = this.formatCurrency(currentValue);
    }, interval);
  }

  hideWinPanel(): void {
    const winPanel = document.getElementById('win-panel');
    if (winPanel) {
      winPanel.style.opacity = '0';
    }
  }

  showInsufficientBalance(): void {
    const balanceDisplay = document.getElementById('balance-display');
    if (balanceDisplay) {
      balanceDisplay.style.color = '#ef4444';
      setTimeout(() => {
        balanceDisplay.style.color = '#ffffff';
      }, 1000);
    }
    this.showErrorMessage('Insufficient balance!');
  }

  showErrorMessage(message: string): void {
    const errorPanel = document.getElementById('error-panel');
    const errorMessage = document.getElementById('error-message');
    
    if (errorPanel && errorMessage) {
      errorMessage.textContent = message;
      errorPanel.style.opacity = '1';
      
      setTimeout(() => {
        errorPanel.style.opacity = '0';
      }, 3000);
    }
  }

  /**
   * Show connection error overlay (blocks all game interaction)
   */
  showConnectionError(message: string): void {
    const overlay = document.getElementById('connection-error-overlay');
    const errorMsg = document.getElementById('connection-error-message');
    
    if (overlay) {
      overlay.style.opacity = '1';
      overlay.style.pointerEvents = 'auto';
    }
    if (errorMsg) {
      errorMsg.textContent = message;
    }
    
    // Setup retry button handler
    const retryBtn = document.getElementById('retry-connection-btn');
    retryBtn?.addEventListener('click', async () => {
      this.hideConnectionError();
      // Attempt to reinitialize connection
      try {
        await this.stakeManager.initialize();
        // Update UI with new balance
        this.balance = this.stakeManager.balance;
        this.updateBalanceDisplay();
        this.betLevels = this.stakeManager.betLevels.map(fromRGSAmount);
        this.currentBetIndex = this.stakeManager.currentBetIndex;
        this.betAmount = this.betLevels[this.currentBetIndex] || 1;
        this.updateBetDisplay();
      } catch (e) {
        this.showConnectionError('Failed to reconnect. Please try again.');
      }
    }, { once: true });
  }

  /**
   * Hide connection error overlay
   */
  hideConnectionError(): void {
    const overlay = document.getElementById('connection-error-overlay');
    if (overlay) {
      overlay.style.opacity = '0';
      overlay.style.pointerEvents = 'none';
    }
  }

  cleanup(): void {
    // Stop auto spin if running
    this.stopAutoSpin();
    
    // Remove game scene event listeners
    if (this.gameScene) {
      this.gameScene.events.off('balanceUpdate');
      this.gameScene.events.off('spinStarted');
      this.gameScene.events.off('spinComplete');
      this.gameScene.events.off('insufficientBalance');
      this.gameScene.events.off('showError');
    }
    
    // Remove Stake Engine listeners
    this.stakeManager.off('balanceUpdate');
    this.stakeManager.off('betChanged');
  }
}
