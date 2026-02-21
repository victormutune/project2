import Phaser from 'phaser';
import { SlotGrid } from '../slot/SlotGrid';
import { ClusterManager } from '../slot/ClusterManager';
import type { ClusterResult } from '../slot/ClusterManager';
import { FootballerMascot } from '../slot/FootballerMascot';
import { slotConfig } from '../gameConfig.json';
import * as utils from '../utils';
import { getStakeEngineManager, StakeEngineManager } from '../stake/StakeEngineManager';
import { fromRGSAmount, toRGSAmount } from '../stake/StakeEngineClient';

/**
 * Interface for Stake Engine communication
 */
export interface StakeEngineResult {
  initialGrid: string[][];
  winClusters: ClusterResult[];
  cascadeResults?: { newSymbols: string[][]; clusters: ClusterResult[] }[];
  totalWin: number;
}

/**
 * SlotGameScene - Main game scene for the Football Slots cluster game
 */
export class SlotGameScene extends Phaser.Scene {
  // Game components
  public grid!: SlotGrid;
  public clusterManager!: ClusterManager;
  
  // Stake Engine Manager
  public stakeManager!: StakeEngineManager;
  
  // Game state
  public isSpinning: boolean = false;
  public balance: number = slotConfig.defaultBalance.value;
  public betAmount: number = slotConfig.defaultBet.value;
  public lastWin: number = 0;
  
  // Audio
  public backgroundMusic!: Phaser.Sound.BaseSound;
  
  // Visual elements
  public background!: Phaser.GameObjects.Image;
  public darkOverlay!: Phaser.GameObjects.Graphics;
  public gridBackground!: Phaser.GameObjects.Graphics;
  public slotFrame!: Phaser.GameObjects.Image;
  public gridMask!: Phaser.GameObjects.Graphics;
  
  // Footballer mascot
  public mascot!: FootballerMascot;
  
  // Eagle mascot on the left pole
  public eagle!: Phaser.GameObjects.Image;
  
  // Engine integration flag (legacy support)
  public useStakeEngine: boolean = false;

  constructor() {
    super({ key: 'SlotGameScene' });
  }

  async create(): Promise<void> {
    const { width, height } = this.scale.gameSize;
    
    // Initialize Stake Engine Manager
    this.stakeManager = getStakeEngineManager();
    
    // Initialize the manager (authenticates with RGS if URL params present)
    await this.stakeManager.initialize();
    
    // Update local state from manager
    this.balance = this.stakeManager.balance;
    this.betAmount = this.stakeManager.currentBetDisplay;
    this.useStakeEngine = this.stakeManager.isRGSMode || this.stakeManager.isSocialMode;
    
    // Setup Stake Engine event listeners
    this.setupStakeEngineListeners();
    
    // Create background
    this.createBackground(width, height);
    
    // Create slot frame and grid
    this.createSlotMachine(width, height);
    
    // Create footballer mascot (positioned to the right of the grid)
    this.createMascot(width, height);
    
    // Create eagle mascot on the left pole
    this.createEagle(width, height);
    
    // Initialize sounds
    this.initializeSounds();
    
    // Play background music
    this.playBackgroundMusic();
    
    // Launch UI scene with Stake Engine data
    this.scene.launch('SlotUIScene', { 
      gameSceneKey: this.scene.key,
      balance: this.balance,
      betAmount: this.betAmount,
      stakeManager: this.stakeManager
    });
    
    // Listen for spin events from UI
    this.events.on('startSpin', this.handleSpin, this);
    this.events.on('updateBet', this.handleBetUpdate, this);
    
    // Cleanup on shutdown
    this.events.once('shutdown', this.cleanup, this);
    
    // Check for round to resume
    if (this.stakeManager.currentRound?.state === 'active') {
      console.log('[SlotGame] Resuming active round:', this.stakeManager.currentRound);
      // Handle round resumption based on saved event
      const savedEvent = this.stakeManager.currentRound.event;
      if (savedEvent) {
        this.handleRoundResume(savedEvent);
      }
    }
  }

  /**
   * Setup event listeners for Stake Engine Manager
   */
  setupStakeEngineListeners(): void {
    // Balance updates from RGS
    this.stakeManager.on('balanceUpdate', (balance: number) => {
      this.balance = balance;
      this.events.emit('balanceUpdate', balance);
    });
    
    // Bet changes
    this.stakeManager.on('betChanged', (betRGS: number, betDisplay: number) => {
      this.betAmount = betDisplay;
    });
    
    // Error handling
    this.stakeManager.on('error', (error: any) => {
      console.error('[SlotGame] Stake Engine error:', error);
      if (error.isInsufficientBalance?.()) {
        this.events.emit('insufficientBalance');
      }
    });
    
    // Session expired
    this.stakeManager.on('sessionExpired', () => {
      console.warn('[SlotGame] Session expired');
      this.showErrorMessage('Session expired. Please refresh the page.');
    });
    
    // Maintenance mode
    this.stakeManager.on('maintenance', () => {
      this.showErrorMessage('Server is under maintenance. Please try again later.');
    });
  }

  /**
   * Handle round resumption from saved event
   * When page refreshes mid-spin, this restores the game state
   */
  handleRoundResume(eventData: string): void {
    try {
      const event = JSON.parse(eventData);
      console.log('[SlotGame] Resuming from event:', event);
      
      // Restore bet amount from saved event
      if (event.betIndex !== undefined) {
        this.stakeManager.setBetLevel(event.betIndex);
        this.betAmount = this.stakeManager.currentBetDisplay;
        console.log('[SlotGame] Restored bet index:', event.betIndex, 'amount:', this.betAmount);
      }
      
      // If we were in the middle of a spin, we need to complete it
      if (event.state === 'spinning') {
        console.log('[SlotGame] Resuming interrupted spin...');
        // The round is still active, so we need to end it properly
        this.time.delayedCall(500, async () => {
          try {
            // End the interrupted round
            const endResult = await this.stakeManager.endRound();
            this.balance = endResult.balance;
            this.events.emit('balanceUpdate', this.balance);
            console.log('[SlotGame] Completed interrupted round, balance:', this.balance);
          } catch (e) {
            console.warn('[SlotGame] Failed to end interrupted round:', e);
          }
        });
      }
    } catch (e) {
      console.warn('[SlotGame] Failed to parse resume event:', e);
    }
  }

  /**
   * Show error message to player
   */
  showErrorMessage(message: string): void {
    // Emit to UI scene to show error
    this.events.emit('showError', message);
  }

  createBackground(width: number, height: number): void {
    this.background = this.add.image(width / 2, height / 2, 'slot_background');
    utils.initScale(this.background, { x: 0.5, y: 0.5 }, width, height);
    this.background.setDepth(0); // Background at lowest depth
    
    // Add dark overlay to make symbols more visible
    this.darkOverlay = this.add.graphics();
    this.darkOverlay.fillStyle(0x000000, 0.5); // 50% black overlay
    this.darkOverlay.fillRect(0, 0, width, height);
    this.darkOverlay.setDepth(0.5);
  }

  createSlotMachine(width: number, height: number): void {
    const centerX = width / 2;
    const centerY = height / 2 - 20;
    
    // Create grid first to get dimensions
    this.grid = new SlotGrid(this, centerX, centerY);
    
    // Create slot frame BEHIND the grid (depth 1)
    this.slotFrame = this.add.image(centerX, centerY, 'slot_frame');
    const frameWidth = this.grid.gridWidth + 100;
    const frameHeight = this.grid.gridHeight + 100;
    utils.initScale(this.slotFrame, { x: 0.5, y: 0.5 }, frameWidth, frameHeight);
    this.slotFrame.setDepth(1); // Frame BEHIND symbols
    
    // Create dark background behind the grid for better symbol visibility
    this.gridBackground = this.add.graphics();
    this.gridBackground.fillStyle(0x1a1a2e, 0.9); // Dark blue-black with 90% opacity
    this.gridBackground.fillRoundedRect(
      centerX - this.grid.gridWidth / 2 - 5,
      centerY - this.grid.gridHeight / 2 - 5,
      this.grid.gridWidth + 10,
      this.grid.gridHeight + 10,
      8
    );
    this.gridBackground.setDepth(2); // Above frame, below symbols
    
    // Set grid container depth ABOVE everything else
    this.grid.container.setDepth(10); // Symbols on top
    
    // Create mask for the grid area
    this.createGridMask(centerX, centerY);
    
    // Create cluster manager
    this.clusterManager = new ClusterManager(this, this.grid);
    
    // Fill grid with initial symbols
    this.grid.fillGridRandom();
  }

  createGridMask(centerX: number, centerY: number): void {
    // Create a graphics object for the mask
    this.gridMask = this.add.graphics();
    this.gridMask.fillStyle(0xffffff);
    this.gridMask.fillRect(
      centerX - this.grid.gridWidth / 2,
      centerY - this.grid.gridHeight / 2,
      this.grid.gridWidth,
      this.grid.gridHeight
    );
    
    // Create geometry mask and apply to grid container
    const mask = this.gridMask.createGeometryMask();
    this.grid.container.setMask(mask);
    this.gridMask.setVisible(false);
  }

  /**
   * Create footballer mascot positioned to the right of the grid
   */
  createMascot(width: number, height: number): void {
    const centerX = width / 2;
    const centerY = height / 2 - 20;
    
    // Position mascot to the right of the grid
    const gridRight = centerX + this.grid.gridWidth / 2;
    const mascotX = gridRight + 100; // 100px to the right of the grid
    const mascotY = centerY + this.grid.gridHeight / 2; // Standing at the bottom of the grid
    
    this.mascot = new FootballerMascot(this, mascotX, mascotY);
  }

  /**
   * Create eagle mascot positioned on the left pole of the grid
   */
  createEagle(width: number, height: number): void {
    const centerX = width / 2;
    const centerY = height / 2 - 20;
    
    // Position eagle on the left side of the grid (on the pole)
    const gridLeft = centerX - this.grid.gridWidth / 2;
    const eagleX = gridLeft - 55; // On the left frame/pole
    const eagleY = centerY - this.grid.gridHeight / 2 + 80; // Near the top of the left pole
    
    // Create eagle image
    this.eagle = this.add.image(eagleX, eagleY, 'eagle_mascot');
    utils.initScale(this.eagle, { x: 0.5, y: 0 }, undefined, 180); // 180px tall
    this.eagle.setDepth(16); // Above the frame
  }

  initializeSounds(): void {
    // Check if the audio key exists before trying to add it
    if (this.cache.audio.exists('lab_slots_bgm')) {
      this.backgroundMusic = this.sound.add('lab_slots_bgm', {
        volume: 0.4,
        loop: true
      });
    } else {
      console.warn('[SlotGame] Background music "lab_slots_bgm" not found in cache - skipping');
    }
  }

  playBackgroundMusic(): void {
    if (this.backgroundMusic && !this.backgroundMusic.isPlaying) {
      try {
        this.backgroundMusic.play();
      } catch (e) {
        console.warn('[SlotGame] Failed to play background music:', e);
      }
    }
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
      console.warn(`[SlotGame] Failed to play sound "${key}":`, e);
    }
  }

  /**
   * Handle spin request from UI
   */
  async handleSpin(): Promise<void> {
    if (this.isSpinning) return;
    
    this.isSpinning = true;
    this.lastWin = 0;
    
    // Emit spin started event
    this.events.emit('spinStarted');
    
    // Mascot gets excited when spin starts
    if (this.mascot) {
      this.mascot.onSpinStart();
    }
    
    // Play spin sound
    this.playSoundSafe('spin_start', { volume: 0.3 });
    
    // Reset any previous winning states
    this.grid.resetWinningStates();
    
    if (this.stakeManager.isRGSMode || this.stakeManager.isSocialMode) {
      // RGS/Social mode - use Stake Engine
      await this.performRGSSpin();
    } else {
      // Demo mode - generate random result locally
      await this.performDemoSpin();
    }
    
    // Update balance with winnings (for demo mode)
    if (this.stakeManager.isDemoMode) {
      this.stakeManager.addWinnings(this.lastWin);
      this.balance = this.stakeManager.balance;
    }
    
    this.events.emit('balanceUpdate', this.balance);
    this.events.emit('spinComplete', this.lastWin);
    
    // Mascot reacts to spin result
    const isBigWin = this.lastWin >= this.betAmount * 10;
    if (this.mascot) {
      this.mascot.onSpinResult(this.lastWin, isBigWin);
    }
    
    // Play big win sound if applicable
    if (isBigWin) {
      this.playSoundSafe('big_win', { volume: 0.5 });
    }
    
    this.isSpinning = false;
  }

  /**
   * Perform spin using RGS/Stake Engine
   */
  async performRGSSpin(): Promise<void> {
    try {
      // Call play API
      const playResult = await this.stakeManager.play('BASE');
      
      if (!playResult.success) {
        this.isSpinning = false;
        if (playResult.error?.isInsufficientBalance()) {
          this.events.emit('insufficientBalance');
        }
        return;
      }
      
      this.balance = playResult.balance;
      
      // Save event for round resumption
      await this.stakeManager.saveEvent(JSON.stringify({ state: 'spinning' }));
      
      // Get result from round data
      const roundResult = playResult.round?.result;
      
      if (roundResult) {
        // Process the server result
        await this.processServerResult(roundResult);
      } else {
        // Fallback to demo spin if no result
        await this.performDemoSpin();
      }
      
      // End the round
      const endResult = await this.stakeManager.endRound();
      this.balance = endResult.balance;
      
    } catch (error) {
      console.error('[SlotGame] RGS spin error:', error);
      // Fallback to demo
      await this.performDemoSpin();
    }
  }

  /**
   * Process server result from RGS
   */
  async processServerResult(result: any): Promise<void> {
    // Clear and refill grid with server result
    await this.grid.clearAndRefill();
    
    // Play spin stop sound
    this.playSoundSafe('spin_stop', { volume: 0.3 });
    
    // Process clusters from server
    if (result.winClusters && result.winClusters.length > 0) {
      const clusterResult = await this.clusterManager.processEngineResult(
        result.initialGrid,
        result.winClusters,
        result.cascadeResults
      );
      this.lastWin = result.totalWin || clusterResult.totalPayout;
    } else {
      // No wins from server
      this.lastWin = 0;
    }
  }

  /**
   * Perform demo spin with random results
   */
  async performDemoSpin(): Promise<void> {
    // Deduct bet locally for demo mode
    if (this.stakeManager.isDemoMode) {
      const playResult = await this.stakeManager.play('BASE');
      if (!playResult.success) {
        this.isSpinning = false;
        if (playResult.error?.isInsufficientBalance()) {
          this.events.emit('insufficientBalance');
        }
        return;
      }
      this.balance = playResult.balance;
    }
    
    // Clear all symbols and refill with new falling symbols
    await this.grid.clearAndRefill();
    
    // Play spin stop sound when symbols land
    this.playSoundSafe('spin_stop', { volume: 0.3 });
    
    // Small delay before checking for wins
    await new Promise<void>(resolve => {
      this.time.delayedCall(200, resolve);
    });
    
    // Process clusters and cascades
    const result = await this.clusterManager.processSpin();
    this.lastWin = result.totalPayout * this.betAmount / 10;
  }

  /**
   * Wait for and process Stake engine result (legacy method)
   */
  async waitForEngineResult(): Promise<void> {
    return new Promise<void>((resolve) => {
      const handleResult = async (result: StakeEngineResult) => {
        // Process the engine result
        const { totalPayout } = await this.clusterManager.processEngineResult(
          result.initialGrid,
          result.winClusters,
          result.cascadeResults
        );
        
        this.lastWin = result.totalWin || totalPayout;
        this.events.off('engineResult', handleResult);
        resolve();
      };
      
      this.events.on('engineResult', handleResult);
      
      // Emit event to request result from Stake engine
      this.events.emit('requestEngineResult', {
        betAmount: this.betAmount
      });
      
      // Timeout fallback for demo mode
      this.time.delayedCall(5000, () => {
        if (this.isSpinning) {
          this.events.off('engineResult', handleResult);
          // Fallback to demo mode
          this.performDemoSpin().then(resolve);
        }
      });
    });
  }

  /**
   * Handle bet amount update from UI
   */
  handleBetUpdate(newBet: number): void {
    this.betAmount = newBet;
    this.stakeManager.setBetAmount(newBet);
  }

  /**
   * External method for Stake engine to send results (legacy support)
   */
  receiveEngineResult(result: StakeEngineResult): void {
    this.events.emit('engineResult', result);
  }

  /**
   * Enable/disable Stake engine mode (legacy support)
   */
  setStakeEngineMode(enabled: boolean): void {
    this.useStakeEngine = enabled;
  }

  /**
   * Cleanup when scene shuts down
   */
  cleanup(): void {
    if (this.backgroundMusic) {
      this.backgroundMusic.stop();
    }
    this.events.off('startSpin', this.handleSpin, this);
    this.events.off('updateBet', this.handleBetUpdate, this);
    
    // Cleanup mascot
    if (this.mascot) {
      this.mascot.destroy();
    }
    
    // Cleanup eagle
    if (this.eagle) {
      this.eagle.destroy();
    }
    
    // Remove Stake Engine listeners
    this.stakeManager.removeAllListeners();
  }

  update(time: number, delta: number): void {
    // Main update loop - most logic is event driven
  }
}
