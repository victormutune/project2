/**
 * Level Manager for slot game
 * Since this is a single-game slot machine, we only have one "level"
 */

// Order of scenes (for potential future expansion)
export const LEVEL_ORDER: string[] = [
  "SlotGameScene"
];

export class LevelManager {
  /**
   * Get the first level scene key
   */
  static getFirstLevelScene(): string | null {
    return LEVEL_ORDER.length > 0 ? LEVEL_ORDER[0] : null;
  }

  /**
   * Get the next level scene key
   */
  static getNextLevelScene(currentSceneKey: string): string | null {
    const currentIndex = LEVEL_ORDER.indexOf(currentSceneKey);
    if (currentIndex === -1 || currentIndex >= LEVEL_ORDER.length - 1) {
      return null;
    }
    return LEVEL_ORDER[currentIndex + 1];
  }

  /**
   * Check if the current level is the last level
   */
  static isLastLevel(currentSceneKey: string): boolean {
    const currentIndex = LEVEL_ORDER.indexOf(currentSceneKey);
    return currentIndex === LEVEL_ORDER.length - 1;
  }

  /**
   * Get current level number (1-based)
   */
  static getLevelNumber(sceneKey: string): number {
    const index = LEVEL_ORDER.indexOf(sceneKey);
    return index + 1;
  }

  /**
   * Get total number of levels
   */
  static getTotalLevels(): number {
    return LEVEL_ORDER.length;
  }
}
