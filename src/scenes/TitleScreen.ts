import Phaser from 'phaser';
import * as utils from '../utils';

export class TitleScreen extends Phaser.Scene {
  // UI elements
  uiContainer!: Phaser.GameObjects.DOMElement;
  
  // Input controls - HTML event handlers
  keydownHandler?: (event: KeyboardEvent) => void;
  clickHandler?: (event: Event) => void;
  
  // Audio
  backgroundMusic!: Phaser.Sound.BaseSound;
  
  // State flags
  isStarting: boolean = false;
  private audioStarted: boolean = false;

  constructor() {
    super({
      key: "TitleScreen",
    });
    this.isStarting = false;
  }

  init(): void {
    // Reset start flag
    this.isStarting = false;
    this.audioStarted = false;
  }

  create(): void {
    // Initialize sounds first (adds to sound manager but does NOT play yet)
    this.initializeSounds();
    
    // Create DOM UI (includes background)
    this.createDOMUI();

    // Set up input controls
    // NOTE: playBackgroundMusic() is NOT called here. Audio must be deferred
    // until a user gesture (click/keydown) to satisfy the browser autoplay policy.
    this.setupInputs();
    
    // Listen for scene shutdown to cleanup event listeners
    this.events.once('shutdown', () => {
      this.cleanupEventListeners();
    });
  }

  createDOMUI(): void {
    let uiHTML = `
      <div id="title-screen-container" class="absolute top-0 left-0 w-full h-full pointer-events-none z-[1000] flex flex-col justify-between items-center" style="font-family: 'SupercellMagic', sans-serif; background-image: url('https://cdn-game-mcp.gambo.ai/25dde2d6-77bb-4382-aec5-52881aaa17aa/images/slot_background.png'); background-size: cover; background-position: center; background-repeat: no-repeat;">
        
        <!-- Dark overlay for better readability -->
        <div class="absolute inset-0 bg-black bg-opacity-40"></div>
        
        <!-- Main Content Container -->
        <div class="relative flex flex-col items-center justify-between pt-8 pb-16 w-full text-center pointer-events-auto h-full z-10">
          
          <!-- Game Title Image Container -->
          <div id="game-title-container" class="flex-shrink-0 flex items-center justify-center mt-8">
            <img id="game-title-image" 
                 src="https://cdn-game-mcp.gambo.ai/690893c1-2bbb-48fe-b37f-2c9afda9c077/images/slot_game_title.png" 
                 alt="Lab Slots" 
                 class="max-h-[320px] mx-20 object-contain pointer-events-none"
                 style="filter: drop-shadow(0 0 30px rgba(74, 222, 128, 0.5)) drop-shadow(4px 4px 8px rgba(0,0,0,0.8));" />
          </div>

          <!-- Features List -->
          <div class="flex flex-col items-center gap-3 my-6">
            <div class="game-3d-container-[#1a1a2e] px-8 py-3 text-cyan-400 text-lg" style="text-shadow: 0 0 10px rgba(34, 211, 238, 0.3);">
              6x5 Cluster Pays Slot
            </div>
            <div class="game-3d-container-[#1a1a2e] px-8 py-3 text-green-400 text-lg" style="text-shadow: 0 0 10px rgba(74, 222, 128, 0.3);">
              Cascading Wins
            </div>
            <div class="game-3d-container-[#1a1a2e] px-8 py-3 text-yellow-400 text-lg" style="text-shadow: 0 0 10px rgba(250, 204, 21, 0.3);">
              Match 5+ Adjacent Symbols
            </div>
          </div>

          <!-- Press Enter Text -->
          <div id="press-enter-text" class="text-white font-bold pointer-events-none flex-shrink-0" style="
            font-size: 36px;
            text-shadow: 0 0 20px rgba(74, 222, 128, 0.5), 3px 3px 0px #000000;
            animation: titleBlink 1s ease-in-out infinite alternate;
          ">PRESS ENTER TO PLAY</div>

        </div>

        <!-- Custom Animations and Styles -->
        <style>
          @keyframes titleBlink {
            from { opacity: 0.4; }
            to { opacity: 1; }
          }
        </style>
      </div>
    `;

    // Add DOM element to the scene
    this.uiContainer = utils.initUIDom(this, uiHTML);
  }

  setupInputs(): void {
    // Start audio the very first time the user interacts with the page.
    // This satisfies Chrome's autoplay policy which blocks AudioContext
    // from starting without a prior user gesture.
    const startAudioOnce = () => {
      if (!this.audioStarted) {
        this.audioStarted = true;
        this.playBackgroundMusic();
      }
    };

    // Add HTML event listeners for keyboard and mouse events
    const handleStart = (event: Event) => {
      event.preventDefault();
      startAudioOnce();
      this.startGame();
    };

    // Listen for Enter and Space key events on the document
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        startAudioOnce();
        this.startGame();
      }
    };

    // Add event listeners
    document.addEventListener('keydown', handleKeyDown);
    
    // Add click event to the UI container
    if (this.uiContainer && this.uiContainer.node) {
      this.uiContainer.node.addEventListener('click', handleStart);
    }

    // Store event listeners for cleanup
    this.keydownHandler = handleKeyDown;
    this.clickHandler = handleStart;
  }

  initializeSounds(): void {
    // Add sound to manager — does NOT play automatically
    this.backgroundMusic = this.sound.add("lab_slots_bgm", {
      volume: 0.4,
      loop: true
    });
  }

  playBackgroundMusic(): void {
    // Only called after a user gesture (click/keydown)
    if (this.backgroundMusic && !this.backgroundMusic.isPlaying) {
      this.backgroundMusic.play();
    }
  }

  startGame(): void {
    // Prevent multiple triggers
    if (this.isStarting) return;
    this.isStarting = true;

    // Play click sound
    this.sound.play('button_click', { volume: 0.3 });

    // Clean up event listeners
    this.cleanupEventListeners();

    // Stop background music (will be restarted in game scene)
    if (this.backgroundMusic) {
      this.backgroundMusic.stop();
    }

    // Add transition effect
    this.cameras.main.fadeOut(500, 0, 0, 0);
    
    // Start slot game scene after delay
    this.time.delayedCall(500, () => {
      this.scene.start('SlotGameScene');
    });
  }

  cleanupEventListeners(): void {
    // Remove HTML event listeners
    if (this.keydownHandler) {
      document.removeEventListener('keydown', this.keydownHandler);
    }
    
    if (this.clickHandler && this.uiContainer && this.uiContainer.node) {
      this.uiContainer.node.removeEventListener('click', this.clickHandler);
    }
  }

  update(): void {
    // Title screen doesn't need special update logic
  }
}
