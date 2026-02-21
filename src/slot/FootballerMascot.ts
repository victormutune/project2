import Phaser from 'phaser';
import * as utils from '../utils';

/**
 * Animation origin data for resetting origin after animation changes
 * These values match the front-facing animations
 */
const ANIMATION_ORIGINS: Record<string, { x: number; y: number }> = {
  'footballer_idle_anim': { x: 0.5, y: 1.0 },
  'footballer_celebrate_anim': { x: 0.5, y: 0.746 }
};

/**
 * Mascot reaction states - simplified to just idle and celebrate
 */
export type MascotState = 'idle' | 'celebrate';

/**
 * FootballerMascot - Animated cartoon footballer that reacts to game wins
 * Character faces forward towards the player
 * Simplified: only idle and celebration animations (no distracting movements during spins)
 * Celebration plays in place without any position or scale movement
 */
export class FootballerMascot extends Phaser.GameObjects.Sprite {
  public currentState: MascotState = 'idle';
  public mascotHeight: number = 280; // Display height of the mascot
  
  constructor(scene: Phaser.Scene, x: number, y: number) {
    // Check if texture exists, use a fallback or skip if not
    const textureKey = scene.textures.exists('footballer_idle_frame1') 
      ? 'footballer_idle_frame1' 
      : '__DEFAULT';
    
    super(scene, x, y, textureKey);
    
    // If default texture, hide the mascot
    if (textureKey === '__DEFAULT') {
      console.warn('[FootballerMascot] Texture not found - mascot disabled');
      this.setVisible(false);
      this.setActive(false);
      return;
    }
    
    // Add to scene
    scene.add.existing(this);
    
    // Initialize scale - mascot is about 280px tall (scaled appropriately for slot game)
    utils.initScale(this, { x: 0.5, y: 1.0 }, undefined, this.mascotHeight);
    
    // Set depth to appear in front of the slot frame but behind UI
    this.setDepth(15);
    
    // Start idle animation
    this.playIdle();
    
    // Listen for animation complete to return to idle
    this.on('animationcomplete', this.onAnimationComplete, this);
  }

  /**
   * Handle animation complete event
   */
  private onAnimationComplete(animation: Phaser.Animations.Animation): void {
    // Return to idle after celebration completes
    if (animation.key === 'footballer_celebrate_anim') {
      this.playIdle();
    }
  }

  /**
   * Play animation and update origin
   */
  private playAnimation(animKey: string): void {
    // Skip if mascot is disabled
    if (!this.active || !this.visible) return;
    
    // Check if animation exists
    if (!this.scene.anims.exists(animKey)) {
      console.warn(`[FootballerMascot] Animation "${animKey}" not found`);
      return;
    }
    
    this.play(animKey, true);
    
    // Reset origin based on animation
    const origin = ANIMATION_ORIGINS[animKey];
    if (origin) {
      this.setOrigin(origin.x, origin.y);
    }
  }

  /**
   * Play idle animation - default standing pose
   */
  playIdle(): void {
    this.currentState = 'idle';
    this.playAnimation('footballer_idle_anim');
  }

  /**
   * Play celebrate animation - when player wins
   * Plays in place without any movement or position changes
   */
  playCelebrate(): void {
    this.currentState = 'celebrate';
    this.playAnimation('footballer_celebrate_anim');
    // No movement tweens - celebration plays in place
  }

  /**
   * React to spin starting - mascot stays idle (no distracting movements)
   */
  onSpinStart(): void {
    // Stay idle - no animation change during spins to avoid distraction
  }

  /**
   * React to spin result - only celebrate on wins
   * @param winAmount - The amount won (0 for no win)
   * @param isBigWin - Whether this is considered a big win
   */
  onSpinResult(winAmount: number, isBigWin: boolean = false): void {
    if (winAmount > 0) {
      this.playCelebrate();
      // No movement effects - celebration plays in place only
    }
    // No reaction on loss - stays idle (no frowning animation)
  }

  /**
   * Destroy and cleanup
   */
  destroy(fromScene?: boolean): void {
    this.off('animationcomplete', this.onAnimationComplete, this);
    super.destroy(fromScene);
  }
}
