import Phaser from 'phaser';
import { SlotGrid } from './SlotGrid';
import { SlotSymbol, getSymbolConfig, getSymbolPayout } from './SlotSymbol';
import { slotConfig } from '../gameConfig.json';

export interface ClusterResult {
  symbolKey: string;
  positions: { col: number; row: number }[];
  size: number;
  payout: number;
}

/**
 * ClusterManager - Handles cluster detection and win calculations
 */
export class ClusterManager {
  public scene: Phaser.Scene;
  public grid: SlotGrid;
  public minClusterSize: number;

  constructor(scene: Phaser.Scene, grid: SlotGrid) {
    this.scene = scene;
    this.grid = grid;
    this.minClusterSize = slotConfig.minClusterSize.value;
  }

  /**
   * Find all winning clusters in the grid
   * A cluster is 5+ adjacent symbols of the same type
   */
  findClusters(): ClusterResult[] {
    const clusters: ClusterResult[] = [];
    const visited: boolean[][] = [];
    
    // Initialize visited array
    for (let col = 0; col < this.grid.gridCols; col++) {
      visited[col] = [];
      for (let row = 0; row < this.grid.gridRows; row++) {
        visited[col][row] = false;
      }
    }

    // Check each cell for clusters
    for (let col = 0; col < this.grid.gridCols; col++) {
      for (let row = 0; row < this.grid.gridRows; row++) {
        if (!visited[col][row]) {
          const symbol = this.grid.getSymbol(col, row);
          if (symbol) {
            const cluster = this.floodFill(col, row, symbol.symbolKey, visited);
            
            if (cluster.length >= this.minClusterSize) {
              // Get payout from symbol's pay table based on cluster size
              const payout = getSymbolPayout(symbol.symbolKey, cluster.length);
              
              clusters.push({
                symbolKey: symbol.symbolKey,
                positions: cluster,
                size: cluster.length,
                payout: payout
              });
            }
          }
        }
      }
    }

    return clusters;
  }

  /**
   * Flood fill algorithm to find connected symbols of same type
   */
  private floodFill(
    startCol: number, 
    startRow: number, 
    symbolKey: string, 
    visited: boolean[][]
  ): { col: number; row: number }[] {
    const cluster: { col: number; row: number }[] = [];
    const stack: { col: number; row: number }[] = [{ col: startCol, row: startRow }];
    
    // Direction vectors for adjacent cells (up, down, left, right)
    const directions = [
      { col: 0, row: -1 },  // up
      { col: 0, row: 1 },   // down
      { col: -1, row: 0 },  // left
      { col: 1, row: 0 }    // right
    ];

    while (stack.length > 0) {
      const current = stack.pop()!;
      const { col, row } = current;
      
      // Skip if out of bounds or already visited
      if (col < 0 || col >= this.grid.gridCols || 
          row < 0 || row >= this.grid.gridRows ||
          visited[col][row]) {
        continue;
      }
      
      const symbol = this.grid.getSymbol(col, row);
      
      // Skip if no symbol or different symbol type
      if (!symbol || symbol.symbolKey !== symbolKey) {
        continue;
      }
      
      // Mark as visited and add to cluster
      visited[col][row] = true;
      cluster.push({ col, row });
      
      // Add adjacent cells to stack
      for (const dir of directions) {
        stack.push({ col: col + dir.col, row: row + dir.row });
      }
    }

    return cluster;
  }

  /**
   * Calculate payout for a cluster (legacy method - now uses getSymbolPayout)
   * Kept for backwards compatibility with engine results
   */
  calculatePayout(symbolKey: string, clusterSize: number): number {
    return getSymbolPayout(symbolKey, clusterSize);
  }

  /**
   * Highlight winning clusters on the grid
   */
  highlightClusters(clusters: ClusterResult[]): void {
    for (const cluster of clusters) {
      for (const pos of cluster.positions) {
        const symbol = this.grid.getSymbol(pos.col, pos.row);
        if (symbol) {
          symbol.showWinHighlight();
        }
      }
    }
  }

  /**
   * Remove winning clusters from the grid with animation
   * Returns promise that resolves when animations complete
   */
  async removeClusters(clusters: ClusterResult[]): Promise<void> {
    const allPositions: { col: number; row: number }[] = [];
    
    for (const cluster of clusters) {
      allPositions.push(...cluster.positions);
    }
    
    const symbolsToRemove = this.grid.removeSymbols(allPositions);
    
    // Play explosion animation for each symbol
    const promises: Promise<void>[] = [];
    for (const symbol of symbolsToRemove) {
      promises.push(new Promise(resolve => {
        symbol.playExplodeAnimation(() => {
          symbol.destroy();
          resolve();
        });
      }));
    }
    
    await Promise.all(promises);
  }

  /**
   * Apply cascade - make symbols fall and fill empty spaces
   * Returns promise that resolves when animations complete
   */
  async applyCascade(newSymbolKeys?: string[][]): Promise<void> {
    // Apply gravity to existing symbols
    const moves = this.grid.applyGravity();
    
    // Animate falling symbols
    const fallPromises: Promise<void>[] = [];
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const targetPos = this.grid.getLocalPosition(move.col, move.toRow);
      
      fallPromises.push(new Promise(resolve => {
        move.symbol.playDropAnimation(targetPos.y, i * 30, resolve);
      }));
    }
    
    // Wait for all falling animations
    await Promise.all(fallPromises);
    
    // Fill empty spaces with new symbols (animation handled inside fillEmptySpaces)
    this.grid.fillEmptySpaces(newSymbolKeys);
    
    // Wait for drop animations to complete
    await this.delay(400);
  }

  /**
   * Process a full spin cycle with cascades
   * This is for demo mode - actual results come from Stake engine
   */
  async processSpin(): Promise<{ totalPayout: number; cascadeCount: number }> {
    let totalPayout = 0;
    let cascadeCount = 0;
    
    // Keep checking for clusters until no more found
    let hasWins = true;
    while (hasWins) {
      const clusters = this.findClusters();
      
      if (clusters.length > 0) {
        cascadeCount++;
        
        // Calculate payout
        for (const cluster of clusters) {
          totalPayout += cluster.payout;
        }
        
        // Highlight winning clusters
        this.highlightClusters(clusters);
        
        // Wait a bit to show the wins
        await this.delay(500);
        
        // Play win sound
        this.scene.sound.play('cluster_win', { volume: 0.3 });
        
        // Remove clusters with animation
        this.scene.sound.play('symbol_explode', { volume: 0.3 });
        await this.removeClusters(clusters);
        
        // Apply cascade
        this.scene.sound.play('cascade_fall', { volume: 0.3 });
        await this.applyCascade();
        
        // Small delay before checking for new clusters
        await this.delay(200);
      } else {
        hasWins = false;
      }
    }
    
    return { totalPayout, cascadeCount };
  }

  /**
   * Process spin with results from Stake engine
   * @param initialGrid - Initial grid from engine
   * @param winClusters - Winning clusters from engine
   * @param cascadeResults - Results for each cascade step
   */
  async processEngineResult(
    initialGrid: string[][],
    winClusters: ClusterResult[],
    cascadeResults?: { newSymbols: string[][]; clusters: ClusterResult[] }[]
  ): Promise<{ totalPayout: number; cascadeCount: number }> {
    let totalPayout = 0;
    let cascadeCount = 0;
    
    // Set initial grid
    this.grid.fillGridWithResult(initialGrid);
    
    // Process initial wins
    if (winClusters.length > 0) {
      for (const cluster of winClusters) {
        totalPayout += cluster.payout;
      }
      
      this.highlightClusters(winClusters);
      await this.delay(500);
      
      this.scene.sound.play('cluster_win', { volume: 0.3 });
      this.scene.sound.play('symbol_explode', { volume: 0.3 });
      await this.removeClusters(winClusters);
      
      cascadeCount++;
    }
    
    // Process cascade results
    if (cascadeResults) {
      for (const cascade of cascadeResults) {
        this.scene.sound.play('cascade_fall', { volume: 0.3 });
        await this.applyCascade(cascade.newSymbols);
        await this.delay(200);
        
        if (cascade.clusters.length > 0) {
          for (const cluster of cascade.clusters) {
            totalPayout += cluster.payout;
          }
          
          this.highlightClusters(cascade.clusters);
          await this.delay(500);
          
          this.scene.sound.play('cluster_win', { volume: 0.3 });
          this.scene.sound.play('symbol_explode', { volume: 0.3 });
          await this.removeClusters(cascade.clusters);
          
          cascadeCount++;
        }
      }
    }
    
    return { totalPayout, cascadeCount };
  }

  /**
   * Helper function for delays
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => {
      this.scene.time.delayedCall(ms, resolve);
    });
  }
}
