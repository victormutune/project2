import Phaser from 'phaser';
import * as utils from '../utils';

// Symbol types and their properties
export interface SymbolConfig {
  key: string;
  name: string;
  isHighPaying: boolean;
  // Payout table based on cluster size: { clusterSize: payout }
  payouts: {
    5: number;
    6: number;
    7: number;
    8: number;
    9: number;
    10: number;
    11: number;
    12: number;  // 12+ uses this value
  };
}

// All available symbols in the game (football themed)
// Pay table from user specification:
// Low paying (J, Q, K, A, Trophy): same values
// High paying: Flag, Boot < Corner Flag, Whistle < Captain Band

export const SYMBOL_CONFIGS: SymbolConfig[] = [
  // Highest paying - Captain Band (Armband)
  { 
    key: 'symbol_captain_band', 
    name: 'Captain Band', 
    isHighPaying: true,
    payouts: { 5: 1.00, 6: 1.50, 7: 2.00, 8: 5.00, 9: 5.00, 10: 20.00, 11: 20.00, 12: 100.00 }
  },
  // High paying - Whistle
  { 
    key: 'symbol_whistle', 
    name: 'Whistle', 
    isHighPaying: true,
    payouts: { 5: 0.50, 6: 1.00, 7: 1.50, 8: 2.50, 9: 2.50, 10: 10.00, 11: 10.00, 12: 50.00 }
  },
  // High paying - Corner Flag (using symbol_yellow_card as Corner Flag)
  { 
    key: 'symbol_yellow_card', 
    name: 'Corner Flag', 
    isHighPaying: true,
    payouts: { 5: 0.50, 6: 1.00, 7: 1.50, 8: 2.50, 9: 2.50, 10: 10.00, 11: 10.00, 12: 50.00 }
  },
  // High paying - Boot
  { 
    key: 'symbol_boot', 
    name: 'Boot', 
    isHighPaying: true,
    payouts: { 5: 0.30, 6: 0.50, 7: 0.70, 8: 1.00, 9: 1.00, 10: 5.00, 11: 5.00, 12: 25.00 }
  },
  // High paying - Flag
  { 
    key: 'symbol_flag', 
    name: 'Flag', 
    isHighPaying: true,
    payouts: { 5: 0.30, 6: 0.50, 7: 0.70, 8: 1.00, 9: 1.00, 10: 5.00, 11: 5.00, 12: 25.00 }
  },
  // Low paying - Trophy (same as J, Q, K, A)
  { 
    key: 'symbol_trophy', 
    name: 'Trophy', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
  // Low paying symbols (card symbols) - all same values
  { 
    key: 'symbol_A', 
    name: 'A', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
  { 
    key: 'symbol_K', 
    name: 'K', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
  { 
    key: 'symbol_Q', 
    name: 'Q', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
  { 
    key: 'symbol_J', 
    name: 'J', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
  // Football symbol (same as low paying)
  { 
    key: 'symbol_football', 
    name: 'Football', 
    isHighPaying: false,
    payouts: { 5: 0.10, 6: 0.20, 7: 0.30, 8: 0.50, 9: 0.50, 10: 2.00, 11: 2.00, 12: 10.00 }
  },
];

// Get symbol config by key
export function getSymbolConfig(key: string): SymbolConfig | undefined {
  return SYMBOL_CONFIGS.find(config => config.key === key);
}

// Get payout for a symbol at a specific cluster size
export function getSymbolPayout(key: string, clusterSize: number): number {
  const config = getSymbolConfig(key);
  if (!config) return 0;
  
  // Clamp cluster size to valid range
  if (clusterSize < 5) return 0;
  if (clusterSize >= 12) return config.payouts[12];
  if (clusterSize >= 10) return config.payouts[10];
  if (clusterSize >= 8) return config.payouts[8];
  
  // For sizes 5, 6, 7 - use exact value
  return config.payouts[clusterSize as 5 | 6 | 7];
}

// Get random symbol key
export function getRandomSymbolKey(): string {
  const index = Math.floor(Math.random() * SYMBOL_CONFIGS.length);
  return SYMBOL_CONFIGS[index].key;
}

/**
 * SlotSymbol - Represents a single symbol on the slot grid
 */
export class SlotSymbol extends Phaser.GameObjects.Container {
  public symbolImage: Phaser.GameObjects.Image;
  public symbolKey: string;
  public gridCol: number;
  public gridRow: number;
  public isWinning: boolean = false;
  public winFrame: Phaser.GameObjects.Image | null = null;
  
  private symbolSize: number;

  constructor(
    scene: Phaser.Scene, 
    x: number, 
    y: number, 
    symbolKey: string,
    symbolSize: number,
    gridCol: number,
    gridRow: number
  ) {
    super(scene, x, y);
    
    this.symbolKey = symbolKey;
    this.symbolSize = symbolSize;
    this.gridCol = gridCol;
    this.gridRow = gridRow;
    
    // Create symbol image
    this.symbolImage = scene.add.image(0, 0, symbolKey);
    
    // Get the max display size for this symbol (same for all symbols)
    // Use 70% of cell size to ensure symbols fit comfortably within cells
    const maxSize = symbolSize * 0.7;
    
    // Scale the symbol to fit within the cell, maintaining aspect ratio
    // Both width and height are constrained to maxSize
    utils.initScale(this.symbolImage, { x: 0.5, y: 0.5 }, maxSize, maxSize);
    
    this.add(this.symbolImage);
    
    // Add to scene
    scene.add.existing(this);
  }

  /**
   * Change the symbol to a different type
   */
  setSymbolType(newKey: string): void {
    this.symbolKey = newKey;
    this.symbolImage.setTexture(newKey);
    
    // Get the max display size for this symbol (same for all symbols)
    // Use 70% of cell size to ensure symbols fit comfortably within cells
    const maxSize = this.symbolSize * 0.7;
    
    // Scale the symbol to fit within the cell, maintaining aspect ratio
    utils.initScale(this.symbolImage, { x: 0.5, y: 0.5 }, maxSize, maxSize);
  }

  /**
   * Update grid position
   */
  setGridPosition(col: number, row: number): void {
    this.gridCol = col;
    this.gridRow = row;
  }

  /**
   * Show win highlight effect
   */
  showWinHighlight(): void {
    if (this.isWinning) return;
    this.isWinning = true;
    
    // Create win frame behind symbol
    if (!this.winFrame) {
      this.winFrame = this.scene.add.image(0, 0, 'win_frame');
      utils.initScale(this.winFrame, { x: 0.5, y: 0.5 }, this.symbolSize, this.symbolSize);
      this.addAt(this.winFrame, 0);
    }
    this.winFrame.setVisible(true);
    
    // Add pulsing animation
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.1,
      scaleY: 1.1,
      duration: 200,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut'
    });
  }

  /**
   * Hide win highlight
   */
  hideWinHighlight(): void {
    this.isWinning = false;
    if (this.winFrame) {
      this.winFrame.setVisible(false);
    }
    this.setScale(1);
  }

  /**
   * Play explosion/removal animation
   */
  playExplodeAnimation(callback?: () => void): void {
    this.scene.tweens.add({
      targets: this,
      scaleX: 0,
      scaleY: 0,
      alpha: 0,
      duration: 300,
      ease: 'Back.easeIn',
      onComplete: () => {
        if (callback) callback();
      }
    });
  }

  /**
   * Play drop animation (for cascade)
   * Simulates gravity with smooth deceleration on landing
   */
  playDropAnimation(targetY: number, delay: number = 0, callback?: () => void): void {
    const distance = Math.abs(targetY - this.y);
    // Duration based on distance for realistic feel
    const duration = Math.min(450, Math.max(250, distance * 1.2));
    
    this.scene.tweens.add({
      targets: this,
      y: targetY,
      duration: duration,
      delay: delay,
      ease: 'Quad.easeOut', // Smooth deceleration instead of bounce
      onComplete: () => {
        // Play wood fall sound when symbol lands
        this.scene.sound.play('wood_fall', { 
          volume: 0.15 + Math.random() * 0.1, // 0.15 to 0.25 volume
          rate: 0.9 + Math.random() * 0.2 // Slightly vary pitch
        });
        
        // Subtle squash effect on landing (reduced)
        this.scene.tweens.add({
          targets: this,
          scaleX: 1.05,
          scaleY: 0.95,
          duration: 35,
          yoyo: true,
          onComplete: () => {
            if (callback) callback();
          }
        });
      }
    });
  }

  /**
   * Play spawn animation (for new symbols appearing)
   */
  playSpawnAnimation(delay: number = 0): void {
    this.setScale(0);
    this.setAlpha(0);
    
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 300,
      delay: delay,
      ease: 'Back.easeOut'
    });
  }

  /**
   * Reset symbol state
   */
  reset(): void {
    this.isWinning = false;
    this.setScale(1);
    this.setAlpha(1);
    this.hideWinHighlight();
  }

  /**
   * Get symbol configuration
   */
  getConfig(): SymbolConfig | undefined {
    return getSymbolConfig(this.symbolKey);
  }
}
