const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// --- RESPONSIVE CANVAS SCALING (THE ANTI-FLOATY FIX) ---
function resizeCanvas() {
    // We lock internal width to 400 so horizontal speed is identical everywhere
    canvas.width = 400; 
    
    if (window.innerWidth <= 600) {
        // Scale internal height to match phone's aspect ratio to eliminate vertical stretch
        let ratio = window.innerHeight / window.innerWidth;
        canvas.height = 400 * ratio; 
    } else {
        // Standard laptop height
        canvas.height = 600;
    }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas(); // Set initial size

// Game Constants and Variables
// Game Constants and Variables
// Apply higher gravity if the screen is 600px or smaller (mobile)
let GRAVITY = window.innerWidth <= 600 ? 0.25 : 0.1; 

let JUMP_STRENGTH = window.innerWidth <= 600 ? -8 : -6;
const PLATFORM_WIDTH = 65;
const PLATFORM_HEIGHT = 12;

let dino;
let platforms = [];
let score = 0;
let highestScore = 0;
let gameOver = false;
let frame = 0;
let isGameRunning = false;

// --- RETRO SOUND ENGINE ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let isMuted = false;

const SoundFx = {
    playTone: function(freq1, freq2, type, duration, vol = 0.05) {
        if (isMuted) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(freq1, audioCtx.currentTime);
        if (freq2) osc.frequency.exponentialRampToValueAtTime(freq2, audioCtx.currentTime + duration);
        gain.gain.setValueAtTime(vol, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    },
    jump: function() { this.playTone(150, 300, 'square', 0.1, 0.03); },
    coin: function() {
        if (isMuted) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();
        this.playTone(987, null, 'sine', 0.1, 0.05);
        setTimeout(() => this.playTone(1318, null, 'sine', 0.3, 0.05), 80);
    },
    gameOver: function() { this.playTone(300, 50, 'sawtooth', 0.6, 0.05); }
};

// Economy Variables
let totalCoins = localStorage.getItem("dinoCoins") ? parseInt(localStorage.getItem("dinoCoins")) : 0;
let unlockedThemes = localStorage.getItem("dinoUnlockedThemes") ? JSON.parse(localStorage.getItem("dinoUnlockedThemes")) : ["default"];

// Hazards & Environment
let isRaining = false;
let rainTimer = 0;
let rainDrops = [];
let fallingIceCreams = [];

// --- THEME SYSTEM ---
const themes = {
    default: { bg: "#87CEEB", dinoMain: "#2ecc71", dinoShade: "#27ae60", platTop: "#32CD32", platBase: "#8B4513", hasRain: false },
    ocean: { bg: "linear-gradient(to bottom, #002147, #000510)", dinoMain: "#ff4500", dinoShade: "#cc3700", platTop: "#20b2aa", platBase: "#c2b280", hasRain: false },
    desert: { bg: "#ffcc66", dinoMain: "#8b4513", dinoShade: "#5c2e0b", platTop: "#edc9af", platBase: "#d2b48c", hasRain: false },
    icecream: { bg: "#f5fffa", dinoMain: "#3e1f04", dinoShade: "#2a1502", platTop: "#ffffff", platBase: "#c68e17", hasRain: false },
    cloud: { bg: "#add8e6", dinoMain: "#ffd700", dinoShade: "#ccac00", platTop: "#ffffff", platBase: "#d3d3d3", hasRain: true }
};

let currentTheme = localStorage.getItem("dinoCurrentTheme") || "default";
if (!unlockedThemes.includes(currentTheme)) currentTheme = "default";

// --- UI MENUS ---
const mainMenu = document.getElementById("main-menu");
const storeMenu = document.getElementById("store-menu");
const gameContainer = document.getElementById("game-container");
const themeIcons = document.querySelectorAll(".theme-icon");
const storeCoinsDisplay = document.getElementById("store-coins");

function updateStoreUI() {
    storeCoinsDisplay.innerText = `My Coins: ${totalCoins}`;
    themeIcons.forEach(icon => {
        let themeName = icon.getAttribute("data-theme");
        icon.classList.remove("selected");
        if (unlockedThemes.includes(themeName)) {
            icon.classList.remove("locked");
            let priceTag = icon.querySelector(".price-tag");
            if (priceTag) priceTag.style.display = "none";
        } else {
            icon.classList.add("locked");
        }
        if (themeName === currentTheme) icon.classList.add("selected");
    });
}

document.getElementById("btn-play").addEventListener("click", startSession);
document.getElementById("btn-play-store").addEventListener("click", startSession);
document.getElementById("btn-store").addEventListener("click", () => {
    updateStoreUI();
    mainMenu.classList.add("hidden");
    storeMenu.classList.remove("hidden");
});
document.getElementById("btn-back").addEventListener("click", () => {
    storeMenu.classList.add("hidden");
    mainMenu.classList.remove("hidden");
});

document.getElementById("btn-mute").addEventListener("click", function() {
    isMuted = !isMuted;
    this.innerText = isMuted ? "Sound: OFF" : "Sound: ON";
    this.style.backgroundColor = isMuted ? "#e74c3c" : "";
});

themeIcons.forEach(icon => {
    icon.addEventListener("click", (e) => {
        let targetIcon = e.target.closest('.theme-icon');
        let themeName = targetIcon.getAttribute("data-theme");
        let price = parseInt(targetIcon.getAttribute("data-price"));

        if (unlockedThemes.includes(themeName)) {
            currentTheme = themeName;
            localStorage.setItem("dinoCurrentTheme", currentTheme);
            updateStoreUI();
        } else {
            if (totalCoins >= price) {
                totalCoins -= price;
                unlockedThemes.push(themeName);
                currentTheme = themeName; 
                localStorage.setItem("dinoCoins", totalCoins);
                localStorage.setItem("dinoUnlockedThemes", JSON.stringify(unlockedThemes));
                localStorage.setItem("dinoCurrentTheme", currentTheme);
                updateStoreUI();
            } else {
                alert(`Not enough coins! You need ${price - totalCoins} more.`);
            }
        }
    });
});

document.getElementById("btn-delete-progress").addEventListener("click", () => {
    if (confirm("Are you sure you want to delete all your progress? This will reset your coins to 0 and lock all purchased themes!")) {
        totalCoins = 0;
        unlockedThemes = ["default"];
        currentTheme = "default";
        localStorage.removeItem("dinoCoins");
        localStorage.removeItem("dinoUnlockedThemes");
        localStorage.removeItem("dinoCurrentTheme");
        updateStoreUI();
        alert("Your progress has been completely reset!");
    }
});

// --- INPUT TRACKING (Keyboard + Mobile Touch) ---
const keys = { ArrowLeft: false, ArrowRight: false };

window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") keys[e.code] = true;
    if (gameOver && (e.code === "Space" || e.code === "Enter")) resetGame();
});
window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") keys[e.code] = false;
});

// Mobile Button Listeners
const btnLeft = document.getElementById("btn-left");
const btnRight = document.getElementById("btn-right");

const pressLeft = (e) => { e.preventDefault(); keys.ArrowLeft = true; };
const releaseLeft = (e) => { e.preventDefault(); keys.ArrowLeft = false; };
const pressRight = (e) => { e.preventDefault(); keys.ArrowRight = true; };
const releaseRight = (e) => { e.preventDefault(); keys.ArrowRight = false; };

if (btnLeft && btnRight) {
    btnLeft.addEventListener("touchstart", pressLeft, {passive: false});
    btnLeft.addEventListener("touchend", releaseLeft);
    btnLeft.addEventListener("touchcancel", releaseLeft);

    btnRight.addEventListener("touchstart", pressRight, {passive: false});
    btnRight.addEventListener("touchend", releaseRight);
    btnRight.addEventListener("touchcancel", releaseRight);
}


// --- GAME LOGIC ---
function startSession() {
    if (!isMuted && audioCtx.state === 'suspended') audioCtx.resume();
    mainMenu.classList.add("hidden");
    storeMenu.classList.add("hidden");
    gameContainer.classList.remove("hidden");
    isGameRunning = true;
    resetGame();
}

function getCurrentCoinValue() {
    return 5 + Math.floor(score / 1500);
}

function resetGame() {
    resizeCanvas(); // Ensure bounds match the device before spawning
    
    // Calculate a dynamic ground level based on screen height
    let groundLevel = canvas.height - 80;

    dino = {
        x: canvas.width / 2 - 15,
        y: groundLevel - 100, // Spawn just above the first platform
        width: 30,
        height: 35,
        velocity_y: 0,
        speed: 5,
        facingLeft: false
    };

    platforms = [];
    rainDrops = [];
    fallingIceCreams = [];
    isRaining = false;
    score = 0;
    gameOver = false;
    frame = 0;

    canvas.style.background = themes[currentTheme].bg;

    // Create the very first platform for the dino to land on
    platforms.push({ 
        x: canvas.width / 2 - PLATFORM_WIDTH / 2, 
        y: groundLevel, 
        width: PLATFORM_WIDTH, 
        height: PLATFORM_HEIGHT, 
        hasCoin: false 
    });

    // Dynamically spawn platforms all the way up the screen
    let maxPlatforms = Math.ceil(canvas.height / 90) + 1;
    for (let i = 1; i <= maxPlatforms; i++) {
        spawnPlatform(groundLevel - (i * 90));
    }

    gameLoop();
}

function spawnPlatform(yPosition) {
    let xPosition = Math.random() * (canvas.width - PLATFORM_WIDTH);
    platforms.push({ x: xPosition, y: yPosition, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, hasCoin: true });
}

function update() {
    if (gameOver) return;

    if (keys.ArrowLeft) { dino.x -= dino.speed; dino.facingLeft = true; }
    if (keys.ArrowRight) { dino.x += dino.speed; dino.facingLeft = false; }

    if (dino.x + dino.width < 0) dino.x = canvas.width;
    else if (dino.x > canvas.width) dino.x = -dino.width;

    dino.velocity_y += GRAVITY;
    dino.y += dino.velocity_y;

    if (dino.velocity_y > 0) {
        for (let i = 0; i < platforms.length; i++) {
            let p = platforms[i];
            if (dino.x < p.x + p.width && dino.x + dino.width > p.x && dino.y + dino.height > p.y && dino.y + dino.height < p.y + p.height + dino.velocity_y) {
                dino.velocity_y = JUMP_STRENGTH;
                SoundFx.jump();
            }
        }
    }

    for (let i = 0; i < platforms.length; i++) {
        let p = platforms[i];
        if (p.hasCoin) {
            let coinX = p.x + p.width / 2;
            let coinY = p.y - 12;
            let coinRadius = 8;
            if (dino.x < coinX + coinRadius && dino.x + dino.width > coinX - coinRadius && dino.y < coinY + coinRadius && dino.y + dino.height > coinY - coinRadius) {
                p.hasCoin = false;
                SoundFx.coin();
                totalCoins += getCurrentCoinValue();
                localStorage.setItem("dinoCoins", totalCoins);
            }
        }
    }

    if (dino.y < canvas.height / 2) {
        let difference = (canvas.height / 2) - dino.y;
        dino.y = canvas.height / 2;
        score += Math.floor(difference);

        for (let i = 0; i < platforms.length; i++) platforms[i].y += difference;
        platforms = platforms.filter(p => p.y < canvas.height);

        let maxPlatforms = Math.ceil(canvas.height / 90) + 1;
        while (platforms.length < maxPlatforms) {
            let highestY = Math.min(...platforms.map(p => p.y));
            spawnPlatform(highestY - (Math.random() * 40 + 70));
        }
    }

    if (themes[currentTheme].hasRain) {
        if (!isRaining && Math.random() < 0.002) {
            isRaining = true;
            rainTimer = Math.floor(Math.random() * 300) + 200;
        }
        if (isRaining) {
            rainDrops.push({ x: Math.random() * canvas.width, y: 0, length: 15, speed: 10 });
            rainDrops.forEach(drop => drop.y += drop.speed);
            rainDrops = rainDrops.filter(drop => drop.y < canvas.height);
            rainTimer--;
            if (rainTimer <= 0) isRaining = false;
        }
    }
     
    if (currentTheme === "icecream" && score > 1700) {
        let spawnChance = 0.005 + ((score - 1700) * 0.000005);
        spawnChance = Math.min(0.035, spawnChance);

        if (fallingIceCreams.length < 2 && Math.random() < spawnChance) { 
            fallingIceCreams.push({ x: Math.random() * canvas.width, y: -20, width: 14, height: 24, speed: 3 + Math.random() * 2 });
        }

        for (let i = 0; i < fallingIceCreams.length; i++) {
            let ic = fallingIceCreams[i];
            ic.y += ic.speed;
            if (dino.x < ic.x + ic.width && dino.x + dino.width > ic.x && dino.y < ic.y + ic.height && dino.y + dino.height > ic.y) {
                if (!gameOver) SoundFx.gameOver();
                gameOver = true;
                if (score > highestScore) highestScore = score;
            }
        }
        fallingIceCreams = fallingIceCreams.filter(ic => ic.y < canvas.height);
    }

    if (dino.y > canvas.height) {
        if (!gameOver) SoundFx.gameOver();
        gameOver = true;
        if (score > highestScore) highestScore = score;
    }
}

// --- DRAWING FUNCTIONS ---
function drawDesert() {
    if (currentTheme !== "desert") return;

    ctx.fillStyle = "#ff4500";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, 150, 60, 0, Math.PI * 2);
    ctx.fill();

    // Dynamically scaled sand dunes for any screen height
    ctx.fillStyle = "#e6b800";
    ctx.beginPath();
    ctx.moveTo(-50, canvas.height);
    ctx.lineTo(canvas.width * 0.4, canvas.height - 200);
    ctx.lineTo(canvas.width * 0.8, canvas.height);
    ctx.fill();

    ctx.fillStyle = "#cca300";
    ctx.beginPath();
    ctx.moveTo(canvas.width * 0.2, canvas.height);
    ctx.lineTo(canvas.width * 0.7, canvas.height - 120);
    ctx.lineTo(canvas.width + 50, canvas.height);
    ctx.fill();
}

function drawDino() {
    let t = themes[currentTheme];
    ctx.fillStyle = t.dinoMain;
    ctx.fillRect(dino.x + 5, dino.y + 10, 20, 25);
    
    let legOffset = (Math.floor(frame / 10) % 2 === 0) ? 2 : 0;
    ctx.fillRect(dino.x + 5, dino.y + 35, 6, 5 - legOffset);
    ctx.fillRect(dino.x + 19, dino.y + 35, 6, 5 + legOffset);

    ctx.fillStyle = t.dinoShade;
    if (dino.facingLeft) {
        ctx.fillRect(dino.x - 5, dino.y, 20, 15);
        ctx.fillRect(dino.x - 10, dino.y + 5, 10, 8);
        ctx.fillStyle = "#000";
        ctx.fillRect(dino.x, dino.y + 3, 3, 3);
    } else {
        ctx.fillRect(dino.x + 15, dino.y, 20, 15);
        ctx.fillRect(dino.x + 30, dino.y + 5, 10, 8);
        ctx.fillStyle = "#000";
        ctx.fillRect(dino.x + 27, dino.y + 3, 3, 3);
    }
}

function drawPlatformsAndCoins() {
    let t = themes[currentTheme];
    for (let i = 0; i < platforms.length; i++) {
        let p = platforms[i];
        ctx.fillStyle = t.platBase;
        ctx.fillRect(p.x, p.y + 4, p.width, p.height - 4);
        ctx.fillStyle = t.platTop;
        ctx.fillRect(p.x, p.y, p.width, 4);

        if (p.hasCoin) {
            let cx = p.x + p.width / 2;
            let cy = p.y - 12;
            let coinWidth = Math.abs(Math.sin(frame * 0.1)) * 8; 
            ctx.fillStyle = "#FFD700";
            ctx.beginPath();
            ctx.ellipse(cx, cy, coinWidth > 1 ? coinWidth : 1, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#DAA520";
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }
}

function drawRain() {
    if (themes[currentTheme].hasRain && isRaining) {
        ctx.strokeStyle = "rgba(41, 128, 185, 0.9)";
        ctx.lineWidth = 3;
        rainDrops.forEach(drop => {
            ctx.beginPath();
            ctx.moveTo(drop.x, drop.y);
            ctx.lineTo(drop.x, drop.y + drop.length);
            ctx.stroke();
        });
    }
}

function drawFallingIceCreams() {
    if (currentTheme !== "icecream" || score <= 1700) return;
    fallingIceCreams.forEach(ic => {
        ctx.fillStyle = "#c68e17"; 
        ctx.beginPath();
        ctx.moveTo(ic.x, ic.y + 10);
        ctx.lineTo(ic.x + ic.width, ic.y + 10);
        ctx.lineTo(ic.x + (ic.width / 2), ic.y + ic.height);
        ctx.fill();

        ctx.fillStyle = "#ffb6c1"; 
        ctx.beginPath();
        ctx.arc(ic.x + (ic.width / 2), ic.y + 10, ic.width / 2, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawUI() {
    let tColor = (currentTheme === "ocean" || currentTheme === "desert") ? "#FFF" : "#333";
    
    ctx.fillStyle = tColor;
    ctx.font = "20px 'Courier New', Courier, monospace";
    ctx.fontWeight = "bold";
    ctx.textAlign = "left";
    ctx.fillText(`Score: ${score}`, 15, 30);

    ctx.textAlign = "right";
    ctx.fillStyle = "#FFD700";
    ctx.fillText(`🪙 ${totalCoins} (+${getCurrentCoinValue()})`, canvas.width - 15, 30);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1;
    ctx.strokeText(`🪙 ${totalCoins} (+${getCurrentCoinValue()})`, canvas.width - 15, 30);
    
    ctx.textAlign = "left"; 

    if (gameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#FFF";
        ctx.textAlign = "center";
        
        ctx.font = "40px 'Courier New', Courier, monospace";
        ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 40);
        
        ctx.font = "20px 'Courier New', Courier, monospace";
        ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height / 2);
        ctx.fillText(`High Score: ${highestScore}`, canvas.width / 2, canvas.height / 2 + 30);
        
        ctx.font = "16px 'Courier New', Courier, monospace";
        ctx.fillText("Tap screen or press Space to Restart", canvas.width / 2, canvas.height / 2 + 80);
        
        ctx.fillStyle = "#2ecc71";
        ctx.fillRect(canvas.width / 2 - 80, canvas.height / 2 + 120, 160, 40);
        ctx.fillStyle = "#FFF";
        ctx.fillText("Main Menu (M)", canvas.width / 2, canvas.height / 2 + 145);
        
        ctx.textAlign = "left";

        if (keys.KeyM) {
            gameOver = false;
            isGameRunning = false;
            gameContainer.classList.add("hidden");
            mainMenu.classList.remove("hidden");
            keys.KeyM = false;
        }
    }
}

window.addEventListener("keydown", (e) => { if (e.code === "KeyM") keys.KeyM = true; });
window.addEventListener("keyup", (e) => { if (e.code === "KeyM") keys.KeyM = false; });

canvas.addEventListener("mousedown", handleCanvasTap);
canvas.addEventListener("touchstart", (e) => {
    // Only intercept if game over so buttons still work
    if (gameOver) {
        e.preventDefault(); 
        handleCanvasTap(e.touches[0]);
    }
}, {passive: false});

function handleCanvasTap(e) {
    if (gameOver) {
        let rect = canvas.getBoundingClientRect();
        
        // NEW: Calculate the scale difference between the physical screen and internal canvas
        let scaleX = canvas.width / rect.width;
        let scaleY = canvas.height / rect.height;

        // NEW: Apply the scale to the exact tap coordinates
        let mouseX = (e.clientX - rect.left) * scaleX;
        let mouseY = (e.clientY - rect.top) * scaleY;

        // Check if the scaled tap falls inside the "Main Menu" button box
        if (mouseX > canvas.width / 2 - 80 && mouseX < canvas.width / 2 + 80 &&
            mouseY > canvas.height / 2 + 120 && mouseY < canvas.height / 2 + 160) {
            gameOver = false;
            isGameRunning = false;
            gameContainer.classList.add("hidden");
            mainMenu.classList.remove("hidden");
        } else {
            resetGame();
        }
    }
}
function gameLoop() {
    if (!isGameRunning) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    update();
    drawDesert();
    drawRain();
    drawPlatformsAndCoins();
    drawFallingIceCreams();
    drawDino();
    drawUI();

    frame++;

    if (!gameOver) {
        requestAnimationFrame(gameLoop);
    }
}