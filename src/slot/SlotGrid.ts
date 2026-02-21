import Phaser from 'phaser';
import { SlotSymbol, getRandomSymbolKey, SYMBOL_CONFIGS } from './SlotSymbol';
import { slotConfig } from '../gameConfig.json';

/**
 * SlotGrid - Manages the 6x5 grid of symbols
 */
export class SlotGrid {
  public scene: Phaser.Scene;
  public symbols: (SlotSymbol | null)[][];
  public container: Phaser.GameObjects.Container;
  
  public gridCols: number;
  public gridRows: number;
  public symbolSize: number;
  public gridWidth: number;
  public gridHeight: number;
  public startX: number;
  public startY: number;

  constructor(scene: Phaser.Scene, centerX: number, centerY: number) {
    this.scene = scene;
    this.gridCols = slotConfig.gridCols.value;
    this.gridRows = slotConfig.gridRows.value;
    this.symbolSize = slotConfig.symbolSize.value;
    
    // Calculate grid dimensions
    this.gridWidth = this.gridCols * this.symbolSize;
    this.gridHeight = this.gridRows * this.symbolSize;
    
    // Store center position for the container
    this.startX = centerX;
    this.startY = centerY;
    
    // Create container at the center of the grid
    this.container = scene.add.container(centerX, centerY);
    
    // Initialize empty grid
    this.symbols = [];
    for (let col = 0; col < this.gridCols; col++) {
      this.symbols[col] = [];
      for (let row = 0; row < this.gridRows; row++) {
        this.symbols[col][row] = null;
      }
    }
  }

  /**
   * Get local position for a grid cell (relative to container center)
   */
  getLocalPosition(col: number, row: number): { x: number; y: number } {
    // Calculate position relative to container center
    // Grid top-left is at (-gridWidth/2, -gridHeight/2) from center
    const localX = -this.gridWidth / 2 + this.symbolSize / 2 + col * this.symbolSize;
    const localY = -this.gridHeight / 2 + this.symbolSize / 2 + row * this.symbolSize;
    return { x: localX, y: localY };
  }

  /**
   * Fill grid with random symbols with falling animation
   * Symbols fall one by one, column by column, from top row to bottom row
   */
  fillGridRandom(): void {
    const symbolDelay = 80; // ms between each symbol starting to fall
    const columnDelay = 50; // additional delay between columns
    const fallDuration = 500; // duration for each symbol to fall
    const fallDistance = this.gridHeight + this.symbolSize * 2; // distance to fall from above
    
    for (let col = 0; col < this.gridCols; col++) {
      for (let row = 0; row < this.gridRows; row++) {
        if (!this.symbols[col][row]) {
          const pos = this.getLocalPosition(col, row);
          const symbolKey = getRandomSymbolKey();
          
          // Start position: all symbols start from the same height above the grid
          const startY = -this.gridHeight / 2 - this.symbolSize * 2;
          
          const symbol = new SlotSymbol(
            this.scene,
            pos.x,
            startY,
            symbolKey,
            this.symbolSize,
            col,
            row
          );
          
          // Initially invisible
          symbol.setAlpha(0);
          
          this.symbols[col][row] = symbol;
          this.container.add(symbol);
          
          // Calculate delay: column offset + row offset (top to bottom, left to right)
          const delay = (col * columnDelay) + (row * symbolDelay);
          
          // Animate: fade in, then fall to position
          this.scene.tweens.add({
            targets: symbol,
            alpha: 1,
            duration: 100,
            delay: delay,
            onComplete: () => {
              // Play land sound when symbol reaches position
              symbol.playDropAnimation(pos.y, 0, () => {
                // Optional: play a subtle land sound
              });
            }
          });
        }
      }
    }
  }

  /**
   * Fill grid with specific result from Stake engine
   * @param resultGrid - 2D array of symbol keys from the math engine
   */
  fillGridWithResult(resultGrid: string[][]): void {
    let animationIndex = 0;
    const baseDelay = 30;
    
    for (let col = 0; col < this.gridCols; col++) {
      for (let row = 0; row < this.gridRows; row++) {
        const pos = this.getLocalPosition(col, row);
        const symbolKey = resultGrid[col]?.[row] || getRandomSymbolKey();
        
        if (this.symbols[col][row]) {
          // Update existing symbol
          this.symbols[col][row]!.setSymbolType(symbolKey);
          this.symbols[col][row]!.reset();
          this.symbols[col][row]!.setPosition(pos.x, pos.y);
        } else {
          // Create new symbol with falling animation
          const startY = -this.gridHeight / 2 - this.symbolSize - (this.gridRows - row) * this.symbolSize;
          
          const symbol = new SlotSymbol(
            this.scene,
            pos.x,
            startY,
            symbolKey,
            this.symbolSize,
            col,
            row
          );
          this.symbols[col][row] = symbol;
          this.container.add(symbol);
          
          const delay = animationIndex * baseDelay;
          symbol.playDropAnimation(pos.y, delay);
          animationIndex++;
        }
      }
    }
  }

  /**
   * Get symbol at grid position
   */
  getSymbol(col: number, row: number): SlotSymbol | null {
    if (col < 0 || col >= this.gridCols || row < 0 || row >= this.gridRows) {
      return null;
    }
    return this.symbols[col][row];
  }

  /**
   * Set symbol at grid position
   */
  setSymbol(col: number, row: number, symbol: SlotSymbol | null): void {
    if (col >= 0 && col < this.gridCols && row >= 0 && row < this.gridRows) {
      this.symbols[col][row] = symbol;
      if (symbol) {
        symbol.setGridPosition(col, row);
      }
    }
  }

  /**
   * Remove symbols at specified positions
   */
  removeSymbols(positions: { col: number; row: number }[]): SlotSymbol[] {
    const removedSymbols: SlotSymbol[] = [];
    
    for (const pos of positions) {
      const symbol = this.symbols[pos.col][pos.row];
      if (symbol) {
        removedSymbols.push(symbol);
        this.symbols[pos.col][pos.row] = null;
      }
    }
    
    return removedSymbols;
  }

  /**
   * Apply gravity - make symbols fall down to fill empty spaces
   * Returns array of moves for animation
   */
  applyGravity(): { symbol: SlotSymbol; fromRow: number; toRow: number; col: number }[] {
    const moves: { symbol: SlotSymbol; fromRow: number; toRow: number; col: number }[] = [];
    
    for (let col = 0; col < this.gridCols; col++) {
      // Start from bottom and move up
      let writeRow = this.gridRows - 1;
      
      for (let readRow = this.gridRows - 1; readRow >= 0; readRow--) {
        const symbol = this.symbols[col][readRow];
        if (symbol) {
          if (readRow !== writeRow) {
            // Move symbol down
            moves.push({
              symbol: symbol,
              fromRow: readRow,
              toRow: writeRow,
              col: col
            });
            this.symbols[col][writeRow] = symbol;
            this.symbols[col][readRow] = null;
            symbol.setGridPosition(col, writeRow);
          }
          writeRow--;
        }
      }
    }
    
    return moves;
  }

  /**
   * Fill empty spaces at top with new symbols
   * Returns new symbols for animation
   */
  fillEmptySpaces(newSymbolKeys?: string[][]): SlotSymbol[] {
    const newSymbols: SlotSymbol[] = [];
    const symbolDelay = 60; // ms between each symbol in same column
    const columnDelay = 40; // additional delay between columns
    
    for (let col = 0; col < this.gridCols; col++) {
      let emptyCount = 0;
      
      // Count empty spaces from top
      for (let row = 0; row < this.gridRows; row++) {
        if (!this.symbols[col][row]) {
          emptyCount++;
        } else {
          break;
        }
      }
      
      // Fill empty spaces from top
      for (let row = 0; row < emptyCount; row++) {
        const pos = this.getLocalPosition(col, row);
        
        // Get symbol key from provided keys or random
        let symbolKey: string;
        if (newSymbolKeys && newSymbolKeys[col] && newSymbolKeys[col][row]) {
          symbolKey = newSymbolKeys[col][row];
        } else {
          symbolKey = getRandomSymbolKey();
        }
        
        // Create symbol above grid - stagger starting positions
        const startY = -this.gridHeight / 2 - this.symbolSize * (emptyCount - row + 1);
        
        const symbol = new SlotSymbol(
          this.scene,
          pos.x,
          startY,
          symbolKey,
          this.symbolSize,
          col,
          row
        );
        
        // Start invisible
        symbol.setAlpha(0);
        
        this.symbols[col][row] = symbol;
        this.container.add(symbol);
        newSymbols.push(symbol);
        
        // Calculate delay based on column and position within column
        const delay = (col * columnDelay) + (row * symbolDelay);
        
        // Fade in then drop
        this.scene.tweens.add({
          targets: symbol,
          alpha: 1,
          duration: 80,
          delay: delay,
          onComplete: () => {
            symbol.playDropAnimation(pos.y, 0);
          }
        });
      }
    }
    
    return newSymbols;
  }

  /**
   * Reset all symbols to non-winning state
   */
  resetWinningStates(): void {
    for (let col = 0; col < this.gridCols; col++) {
      for (let row = 0; row < this.gridRows; row++) {
        const symbol = this.symbols[col][row];
        if (symbol) {
          symbol.hideWinHighlight();
        }
      }
    }
  }

  /**
   * Get all symbols as flat array
   */
  getAllSymbols(): SlotSymbol[] {
    const allSymbols: SlotSymbol[] = [];
    for (let col = 0; col < this.gridCols; col++) {
      for (let row = 0; row < this.gridRows; row++) {
        const symbol = this.symbols[col][row];
        if (symbol) {
          allSymbols.push(symbol);
        }
      }
    }
    return allSymbols;
  }

  /**
   * Clear all symbols with animation and refill with new falling symbols
   * Existing symbols fall downward and disappear, then new symbols fall from above
   * Returns a promise that resolves when all animations complete
   */
  clearAndRefill(): Promise<void> {
    return new Promise((resolve) => {
      const allSymbols = this.getAllSymbols();
      
      let completedAnimations = 0;
      const totalSymbols = allSymbols.length;
      
      if (totalSymbols === 0) {
        // No symbols to clear, just fill
        this.fillGridWithFallingAnimation().then(resolve);
        return;
      }
      
      // Animate symbols falling DOWN and fading out (bottom rows first, then upper rows)
      for (let col = 0; col < this.gridCols; col++) {
        // Process rows from bottom to top for natural falling effect
        for (let row = this.gridRows - 1; row >= 0; row--) {
          const symbol = this.symbols[col][row];
          if (symbol) {
            // Bottom rows fall first, top rows follow
            // Stagger by column and row (reversed - bottom first)
            const rowFromBottom = this.gridRows - 1 - row;
            const delay = col * 25 + rowFromBottom * 40;
            
            // Fall distance - symbols fall below the grid
            const fallTarget = this.gridHeight / 2 + this.symbolSize * 3;
            
            this.scene.tweens.add({
              targets: symbol,
              y: fallTarget,
              alpha: 0,
              duration: 350,
              delay: delay,
              ease: 'Quad.easeIn', // Accelerate like gravity
              onComplete: () => {
                symbol.destroy();
                completedAnimations++;
                
                // When all exit animations done, start filling
                if (completedAnimations >= totalSymbols) {
                  // Clear grid array
                  for (let c = 0; c < this.gridCols; c++) {
                    for (let r = 0; r < this.gridRows; r++) {
                      this.symbols[c][r] = null;
                    }
                  }
                  
                  // Small delay before new symbols fall from above
                  this.scene.time.delayedCall(150, () => {
                    this.fillGridWithFallingAnimation().then(resolve);
                  });
                }
              }
            });
          }
        }
      }
    });
  }

  /**
   * Fill grid with new symbols falling from above realistically
   * Returns a promise that resolves when all symbols have landed
   */
  fillGridWithFallingAnimation(): Promise<void> {
    return new Promise((resolve) => {
      const symbolDelay = 50; // ms between each symbol in same column
      const columnDelay = 80; // delay between columns
      let totalSymbols = this.gridCols * this.gridRows;
      let landedSymbols = 0;
      
      for (let col = 0; col < this.gridCols; col++) {
        for (let row = 0; row < this.gridRows; row++) {
          const pos = this.getLocalPosition(col, row);
          const symbolKey = getRandomSymbolKey();
          
          // Start position: staggered heights above the grid for realistic falling
          // Symbols in same column start at different heights
          const startY = -this.gridHeight / 2 - this.symbolSize * (this.gridRows - row + 2);
          
          const symbol = new SlotSymbol(
            this.scene,
            pos.x,
            startY,
            symbolKey,
            this.symbolSize,
            col,
            row
          );
          
          // Initially invisible
          symbol.setAlpha(0);
          
          this.symbols[col][row] = symbol;
          this.container.add(symbol);
          
          // Calculate delay: column by column, then row by row within column
          const delay = (col * columnDelay) + (row * symbolDelay);
          
          // Animate: fade in quickly, then fall with smooth easing (reduced bounce)
          this.scene.tweens.add({
            targets: symbol,
            alpha: 1,
            duration: 50,
            delay: delay,
            onComplete: () => {
              // Calculate fall distance for realistic timing
              const fallDistance = pos.y - symbol.y;
              const fallDuration = Math.sqrt(fallDistance * 2) * 12; // Slightly faster
              
              this.scene.tweens.add({
                targets: symbol,
                y: pos.y,
                duration: Math.max(250, Math.min(450, fallDuration)),
                ease: 'Quad.easeOut', // Smooth deceleration instead of bounce
                onComplete: () => {
                  // Play wood fall sound when symbol lands (vary volume and rate slightly for each)
                  this.scene.sound.play('wood_fall', { 
                    volume: 0.15 + Math.random() * 0.1, // 0.15 to 0.25 volume
                    rate: 0.9 + Math.random() * 0.2 // Slightly vary pitch
                  });
                  
                  // Subtle squash effect on landing (reduced)
                  this.scene.tweens.add({
                    targets: symbol,
                    scaleX: 1.05,
                    scaleY: 0.95,
                    duration: 40,
                    yoyo: true,
                    ease: 'Sine.easeOut',
                    onComplete: () => {
                      landedSymbols++;
                      if (landedSymbols >= totalSymbols) {
                        resolve();
                      }
                    }
                  });
                }
              });
            }
          });
        }
      }
    });
  }

  /**
   * Destroy all symbols and clean up
   */
  destroy(): void {
    for (let col = 0; col < this.gridCols; col++) {
      for (let row = 0; row < this.gridRows; row++) {
        const symbol = this.symbols[col][row];
        if (symbol) {
          symbol.destroy();
        }
      }
    }
    this.container.destroy();
  }
}
