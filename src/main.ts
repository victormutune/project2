import Phaser from "phaser";
import { screenSize, debugConfig, renderConfig } from "./gameConfig.json";
import "./styles/tailwind.css";
import { Preloader } from "./scenes/Preloader";
import { TitleScreen } from "./scenes/TitleScreen";
import { SlotGameScene } from "./scenes/SlotGameScene";
import { SlotUIScene } from "./scenes/SlotUIScene";
import { getStakeEngineManager, StakeEngineManager } from "./stake/StakeEngineManager";
import { fromRGSAmount, toRGSAmount, formatBalance, StakeEngineError } from "./stake/StakeEngineClient";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: screenSize.width.value,
  height: screenSize.height.value,
  backgroundColor: "#0a0a1a",
  parent: 'game-container',
  dom: {
    createContainer: true
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    // Ensure the game fills the parent container without extra padding
    width: screenSize.width.value,
    height: screenSize.height.value,
    min: {
      width: 320,
      height: 213  // 320 * (768/1152) to maintain aspect ratio
    },
    max: {
      width: 1920,
      height: 1280
    }
  },
  physics: {
    default: "arcade",
    arcade: {
      fps: 120,
      debug: debugConfig.debug.value,
      debugShowBody: debugConfig.debug.value,
      debugShowStaticBody: debugConfig.debug.value,
      debugShowVelocity: debugConfig.debug.value,
    },
  },
  pixelArt: renderConfig.pixelArt.value,
};

const game = new Phaser.Game(config);

// Strictly add scenes in the following order: Preloader, TitleScreen, level scenes, UI-related scenes

// Preloader: Load all game resources
game.scene.add("Preloader", Preloader, true);

// TitleScreen
game.scene.add("TitleScreen", TitleScreen);

// Game scene
game.scene.add("SlotGameScene", SlotGameScene);

// UI scene
game.scene.add("SlotUIScene", SlotUIScene);

// Export game instance
export { game };

// ============================================================================
// Stake Engine Integration API
// ============================================================================

/**
 * API interface for external communication with the game
 */
export interface FootballSlotsAPI {
  // Manager access
  getManager: () => StakeEngineManager;
  
  // Mode detection
  getMode: () => 'rgs' | 'social' | 'demo';
  isRGSMode: () => boolean;
  isSocialMode: () => boolean;
  isDemoMode: () => boolean;
  
  // Balance operations
  getBalance: () => number;
  getFormattedBalance: () => string;
  refreshBalance: () => Promise<number>;
  
  // Bet operations
  getCurrentBet: () => number;
  getBetLevels: () => number[];
  setBetLevel: (index: number) => boolean;
  increaseBet: () => boolean;
  decreaseBet: () => boolean;
  
  // Game state
  isSpinning: () => boolean;
  
  // Engine result (for external math engines)
  sendEngineResult: (result: any) => void;
  
  // Event listeners
  on: (event: string, callback: Function) => void;
  off: (event: string, callback: Function) => void;
  
  // Currency utilities
  fromRGSAmount: (amount: number) => number;
  toRGSAmount: (amount: number) => number;
  formatBalance: (amount: number, currency: string) => string;
}

// Initialize Stake Engine Manager
const stakeManager = getStakeEngineManager({
  defaultBalance: 1000,
  defaultBetLevels: [
    100000,    // $0.10
    200000,    // $0.20
    500000,    // $0.50
    1000000,   // $1.00
    2000000,   // $2.00
    5000000,   // $5.00
    10000000,  // $10.00
    25000000,  // $25.00
    50000000,  // $50.00
    100000000  // $100.00
  ],
  defaultBetIndex: 3, // $1.00
  onError: (error: StakeEngineError) => {
    console.error('[FootballSlots] Stake Engine Error:', error.code, error.message);
  },
  onModeChange: (mode) => {
    console.log('[FootballSlots] Mode changed to:', mode);
  }
});

// Global API for Stake Engine / external communication
(window as any).FootballSlotsAPI = {
  /**
   * Get the Stake Engine Manager instance
   */
  getManager: () => stakeManager,
  
  /**
   * Get current game mode
   */
  getMode: () => stakeManager.mode,
  isRGSMode: () => stakeManager.isRGSMode,
  isSocialMode: () => stakeManager.isSocialMode,
  isDemoMode: () => stakeManager.isDemoMode,
  
  /**
   * Balance operations
   */
  getBalance: () => stakeManager.balance,
  getFormattedBalance: () => stakeManager.formattedBalance,
  refreshBalance: () => stakeManager.refreshBalance(),
  
  /**
   * Bet operations
   */
  getCurrentBet: () => stakeManager.currentBetDisplay,
  getBetLevels: () => stakeManager.betLevels.map(fromRGSAmount),
  setBetLevel: (index: number) => stakeManager.setBetLevel(index),
  increaseBet: () => stakeManager.increaseBet(),
  decreaseBet: () => stakeManager.decreaseBet(),
  
  /**
   * Game state
   */
  isSpinning: () => {
    const slotScene = game.scene.getScene('SlotGameScene') as SlotGameScene;
    return slotScene?.isSpinning ?? false;
  },
  
  /**
   * Send spin result from external math engine
   */
  sendEngineResult: (result: any) => {
    const slotScene = game.scene.getScene('SlotGameScene') as SlotGameScene;
    if (slotScene) {
      slotScene.receiveEngineResult(result);
    }
  },
  
  /**
   * Event listeners
   */
  on: (event: string, callback: Function) => {
    stakeManager.on(event, callback as any);
  },
  off: (event: string, callback: Function) => {
    stakeManager.off(event, callback as any);
  },
  
  /**
   * Currency utilities
   */
  fromRGSAmount,
  toRGSAmount,
  formatBalance: (amount: number, currency: string) => {
    return formatBalance({ amount: toRGSAmount(amount), currency: currency as any });
  }
} as FootballSlotsAPI;

// Also keep legacy API name for backwards compatibility
(window as any).LabSlotsAPI = (window as any).FootballSlotsAPI;

// Export manager for internal use
export { stakeManager };
