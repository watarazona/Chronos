/**
 * CHRONOS BUILDER - Core Application Logic
 * Vanilla JS implementation focusing on performance and encapsulation.
 */

// --- 1. STATE MANAGEMENT ---

// Default initial state
const getDefaultState = () => {
    // Set target date to exactly 7 days from now
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 7);
    // Format to YYYY-MM-DDThh:mm for input compatibility
    const dateString = new Date(defaultDate.getTime() - (defaultDate.getTimezoneOffset() * 60000)).toISOString().slice(0,16);

    return {
        config: {
            targetDate: dateString,
            soundEnabled: false,
            showEndMessage: false,
            endMessageText: '¡YA ESTAMOS EN VIVO!'
        },
        background: {
            color: '#0f172a',
            image: null, // Base64 dataURL
            size: 'cover',
            overlayColor: '#000000',
            overlayOpacity: 0.4
        },
        elements: [
            {
                id: 'timer-main',
                type: 'timer',
                x: 50,
                y: 55,
                style: 'glass', 
                color: '#ffffff',
                scale: 1,
                lang: 'es'
            },
            {
                id: 'text-1',
                type: 'text',
                content: 'LANZAMIENTO EN',
                font: 'Montserrat',
                weight: '700',
                color: '#38bdf8',
                scale: 2,
                letterSpacing: 0.2,
                align: 'center',
                x: 50,
                y: 25
            }
        ]
    };
};

let appState = getDefaultState();
let selectedElementId = null;
let timerInterval = null;
let isFullscreen = false;

// --- UNDO & REDO HISTORY STACKS ---
const maxHistory = 50;
let undoStack = [];
let redoStack = [];

function saveStateForUndo() {
    const stateClone = JSON.parse(JSON.stringify(appState));
    if (undoStack.length > 0) {
        const lastState = JSON.stringify(undoStack[undoStack.length - 1]);
        if (lastState === JSON.stringify(stateClone)) {
            return;
        }
    }
    undoStack.push(stateClone);
    if (undoStack.length > maxHistory) {
        undoStack.shift();
    }
    redoStack = []; // Clear redo stack on new action
}

// --- 2. DOM ELEMENTS CACHE ---
const DOM = {
    workspace: document.getElementById('workspace'),
    renderArea: document.getElementById('render-area'),
    layerBgImage: document.getElementById('layer-bg-image'),
    layerBgOverlay: document.getElementById('layer-bg-overlay'),
    layerElements: document.getElementById('layer-elements'),
    
    // Inputs General
    inDate: document.getElementById('input-target-date'),
    inBgColor: document.getElementById('input-bg-color'),
    inBgImage: document.getElementById('input-bg-image'),
    inBgSize: document.getElementById('input-bg-size'),
    inOverlayColor: document.getElementById('input-overlay-color'),
    inOverlayOpacity: document.getElementById('input-overlay-opacity'),
    inSound: document.getElementById('input-sound'),
    inShowEndMsg: document.getElementById('input-show-end-msg'),
    inEndMsgText: document.getElementById('input-end-msg-text'),
    endMsgTextContainer: document.getElementById('end-msg-text-container'),
    bgControls: document.getElementById('bg-image-controls'),
    btnRemoveBg: document.getElementById('btn-remove-bg'),
    
    // Inputs Element properties
    propContent: document.getElementById('prop-content'),
    propFont: document.getElementById('prop-font'),
    propWeight: document.getElementById('prop-weight'),
    propColor: document.getElementById('prop-color'),
    propSize: document.getElementById('prop-size'),
    valSize: document.getElementById('val-size'),
    propTracking: document.getElementById('prop-tracking'),
    propX: document.getElementById('prop-x'),
    propY: document.getElementById('prop-y'),
    btnAlignCenterX: document.getElementById('btn-align-center-x'),
    btnAlignCenterY: document.getElementById('btn-align-center-y'),
    propTimerLang: document.getElementById('prop-timer-lang'),
    
    // Sections
    tabBtns: document.querySelectorAll('[data-tab]'),
    tabGeneral: document.getElementById('tab-general'),
    tabElement: document.getElementById('tab-element'),
    elControls: document.getElementById('element-controls'),
    noSelMsg: document.getElementById('no-selection-msg'),
    ctrlsText: document.getElementById('controls-text'),
    ctrlsTimer: document.getElementById('controls-timer'),
    
    // Global actions
    btnAddText: document.getElementById('btn-add-text'),
    btnDeleteEl: document.getElementById('btn-delete-element'),
    btnSave: document.getElementById('btn-save'),
    btnShare: document.getElementById('btn-share'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnExitFullscreen: document.getElementById('btn-exit-fullscreen'),
    btnResetProject: document.getElementById('btn-reset-project'),
    
    // Help
    btnHelp: document.getElementById('btn-help'),
    helpModal: document.getElementById('help-modal'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    btnCloseHelpConfirm: document.getElementById('btn-close-help-confirm')
};

// --- 3. CORE RENDER ENGINE ---

// Renders the background styling
function renderBackground() {
    const bg = appState.background;
    
    // Base color
    DOM.workspace.style.setProperty('--canvas-bg', bg.color);
    DOM.renderArea.style.backgroundColor = bg.color;
    
    // Image
    if (bg.image) {
        DOM.layerBgImage.style.backgroundImage = `url(${bg.image})`;
        DOM.layerBgImage.style.backgroundSize = bg.size;
        DOM.bgControls.classList.remove('hidden');
    } else {
        DOM.layerBgImage.style.backgroundImage = 'none';
        DOM.bgControls.classList.add('hidden');
    }
    
    // Overlay
    DOM.layerBgOverlay.style.backgroundColor = bg.overlayColor;
    DOM.layerBgOverlay.style.opacity = bg.overlayOpacity;
}

// Formatter for time remaining
function calculateTimeRemaining(targetStr) {
    const total = Date.parse(targetStr) - Date.parse(new Date());
    if (total <= 0) return { d: '00', h: '00', m: '00', s: '00', ended: true };
    
    const seconds = Math.floor((total / 1000) % 60);
    const minutes = Math.floor((total / 1000 / 60) % 60);
    const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
    const days = Math.floor(total / (1000 * 60 * 60 * 24));
    
    return {
        d: days.toString().padStart(2, '0'),
        h: hours.toString().padStart(2, '0'),
        m: minutes.toString().padStart(2, '0'),
        s: seconds.toString().padStart(2, '0'),
        ended: false
    };
}

// Cache to hold previous time values to trigger animations only on change
let previousTimeValues = { d: null, h: null, m: null, s: null };

// Generates HTML for a Timer element
function generateTimerHTML(el) {
    const time = calculateTimeRemaining(appState.config.targetDate);
    
    // Render custom final message if countdown is ended and showEndMessage is enabled
    if (time.ended && appState.config.showEndMessage) {
        return `
            <div class="text-center font-bold tracking-wide transition-all duration-500" style="
                color: ${el.color};
                font-size: clamp(1.2rem, 5.5cqw, 5rem);
                animation: popIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                transform: scale(${el.scale});
                transform-origin: center center;
            ">
                ${appState.config.endMessageText || '¡YA ESTAMOS EN VIVO!'}
            </div>
        `;
    }

    const labels = {
        es: ['Días', 'Horas', 'Minutos', 'Segundos'],
        en: ['Days', 'Hours', 'Minutes', 'Seconds'],
        none: ['', '', '', '']
    };
    const lang = labels[el.lang] || labels['es'];
    
    const createUnit = (val, label, idKey) => `
        <div class="timer-unit">
            <div class="timer-value font-bold font-['Inter'] tracking-tighter" style="color: ${el.color}" id="tval-${idKey}-${el.id}">
                <span class="num-transition" data-val="${val}">${val}</span>
            </div>
            ${label ? `<div class="timer-label font-medium tracking-widest uppercase mt-1 opacity-80" style="color: ${el.color}">${label}</div>` : ''}
        </div>
    `;

    // Check if value changed to re-trigger animation (handled in tick function, here we just build base)
    return `
        <div class="flex gap-[3cqw] style-${el.style}" style="transform: scale(${el.scale}); transform-origin: center center;">
            ${createUnit(time.d, lang[0], 'd')}
            <div class="timer-separator font-bold opacity-50 flex items-center justify-center" style="color: ${el.color}">:</div>
            ${createUnit(time.h, lang[1], 'h')}
            <div class="timer-separator font-bold opacity-50 flex items-center justify-center" style="color: ${el.color}">:</div>
            ${createUnit(time.m, lang[2], 'm')}
            <div class="timer-separator font-bold opacity-50 flex items-center justify-center" style="color: ${el.color}">:</div>
            ${createUnit(time.s, lang[3], 's')}
        </div>
    `;
}

// Generates HTML for a Text element
function generateTextHTML(el) {
    return `
        <div class="whitespace-nowrap" style="
            font-family: '${el.font}', sans-serif;
            font-weight: ${el.weight};
            color: ${el.color};
            font-size: calc(${el.scale} * 1.6cqw);
            letter-spacing: ${el.letterSpacing || 0}em;
            text-align: ${el.align || 'center'};
            text-shadow: 0 4px 12px rgba(0,0,0,0.3);
        ">
            ${el.content}
        </div>
    `;
}

// Renders all elements onto the canvas
function renderElements() {
    DOM.layerElements.innerHTML = '';
    
    appState.elements.forEach(el => {
        const wrapper = document.createElement('div');
        wrapper.className = `canvas-element ${selectedElementId === el.id ? 'selected' : ''}`;
        wrapper.id = el.id;
        wrapper.dataset.id = el.id;
        
        // Positioning
        wrapper.style.left = `${el.x}%`;
        wrapper.style.top = `${el.y}%`;
        
        // Content
        if (el.type === 'timer') {
            wrapper.innerHTML = generateTimerHTML(el);
        } else if (el.type === 'text') {
            wrapper.innerHTML = generateTextHTML(el);
        }
        
        DOM.layerElements.appendChild(wrapper);
    });
}

// Speech Synthesis Helper
function speak(text, lang = 'es-ES') {
    if (!window.speechSynthesis) return;
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = 1.1;
        window.speechSynthesis.speak(utterance);
    } catch (e) { console.error("Speech error", e); }
}

// The Animation Loop for the Timer
function tick() {
    const time = calculateTimeRemaining(appState.config.targetDate);
    const totalSeconds = Math.ceil((Date.parse(appState.config.targetDate) - Date.parse(new Date())) / 1000);
    
    // Voice & Synth sound countdown in the last 10 seconds
    if (appState.config.soundEnabled && totalSeconds >= 0 && totalSeconds <= 10) {
        if (window.lastSpokenSecond !== totalSeconds) {
            window.lastSpokenSecond = totalSeconds;
            
            // Play synthesized sound warning chime/tick
            playCountdownTick(totalSeconds);
            
            // Speak voice (if system TTS is available/supported)
            let speechLang = 'es-ES';
            const timerEl = appState.elements.find(el => el.type === 'timer');
            if (timerEl && timerEl.lang === 'en') {
                speechLang = 'en-US';
            }
            
            let textToSpeak = totalSeconds.toString();
            if (totalSeconds === 0) {
                textToSpeak = appState.config.showEndMessage ? appState.config.endMessageText : (speechLang === 'en-US' ? 'Go!' : '¡Tiempo!');
            }
            
            speak(textToSpeak, speechLang);
        }
    }
    
    // Fallback ending behavior
    if (time.ended && appState.config.soundEnabled && !window.soundPlayed) {
        window.soundPlayed = true;
        renderElements();
    }

    appState.elements.filter(el => el.type === 'timer').forEach(el => {
        const updateUnit = (key, val) => {
            const node = document.getElementById(`tval-${key}-${el.id}`);
            if (node) {
                const span = node.querySelector('span');
                if (span.dataset.val !== val) {
                    // Value changed, animate
                    const newSpan = document.createElement('span');
                    newSpan.className = 'num-transition';
                    newSpan.dataset.val = val;
                    newSpan.innerText = val;
                    node.innerHTML = '';
                    node.appendChild(newSpan);
                }
            }
        };
        
        updateUnit('d', time.d);
        updateUnit('h', time.h);
        updateUnit('m', time.m);
        updateUnit('s', time.s);
    });
}


// --- 4. DRAG & DROP AND INTERACTION ---

let isDragging = false;
let dragTarget = null;
let startX, startY;
let startElX, startElY;
window.isEditingText = false;

DOM.layerElements.addEventListener('mousedown', (e) => {
    if (window.isViewer || window.isEditingText) return; // Ignore drag triggers in viewer mode or while inline editing

    // Exit if clicked exactly on resize handle (pseudo-element), handled roughly by padding check if needed
    const elementNode = e.target.closest('.canvas-element');
    
    if (elementNode) {
        saveStateForUndo(); // Save state before drag starts
        
        // Select element
        selectElement(elementNode.dataset.id);
        
        // Start drag
        isDragging = true;
        dragTarget = elementNode;
        
        startX = e.clientX;
        startY = e.clientY;
        
        // Find current percentage position
        const elState = appState.elements.find(el => el.id === dragTarget.dataset.id);
        startElX = elState.x;
        startElY = elState.y;
        
        e.preventDefault(); // Prevents text selection while dragging
    } else {
        // Clicked empty space
        selectElement(null);
    }
});

// Inline editing on double click
DOM.layerElements.addEventListener('dblclick', (e) => {
    if (window.isViewer) return; // Disable editing in viewer mode
    const elementNode = e.target.closest('.canvas-element');
    if (elementNode) {
        const el = appState.elements.find(item => item.id === elementNode.dataset.id);
        if (el && el.type === 'text') {
            const textContainer = elementNode.querySelector('div');
            if (textContainer) {
                saveStateForUndo(); // Save state before inline editing starts
                
                // Prevent drag
                window.isEditingText = true;
                textContainer.contentEditable = "true";
                textContainer.focus();
                
                // Select all text inside element
                const range = document.createRange();
                range.selectNodeContents(textContainer);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
                
                // Handle finishing or canceling
                const finishEdit = () => {
                    textContainer.contentEditable = "false";
                    window.isEditingText = false;
                    const newContent = textContainer.innerText.trim();
                    if (newContent) {
                        el.content = newContent;
                        if (selectedElementId === el.id) {
                            DOM.propContent.value = newContent;
                        }
                    } else {
                        // Restore if empty
                        textContainer.innerText = el.content;
                    }
                    renderElements();
                    saveToLocal();
                };
                
                textContainer.addEventListener('blur', finishEdit, { once: true });
                textContainer.addEventListener('keydown', (keyEvent) => {
                    if (keyEvent.key === 'Enter') {
                        keyEvent.preventDefault();
                        textContainer.blur();
                    }
                    if (keyEvent.key === 'Escape') {
                        keyEvent.preventDefault();
                        textContainer.innerText = el.content; // revert
                        textContainer.blur();
                    }
                });
            }
        }
    }
});

document.addEventListener('mousemove', (e) => {
    if (!isDragging || !dragTarget) return;

    const rect = DOM.renderArea.getBoundingClientRect();
    
    // Calculate delta in pixels
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    // Convert delta to percentages relative to container
    const pDx = (dx / rect.width) * 100;
    const pDy = (dy / rect.height) * 100;
    
    let newX = startElX + pDx;
    let newY = startElY + pDy;
    
    // Constrain to reasonable bounds (can allow slight overflow)
    newX = Math.max(0, Math.min(100, newX));
    newY = Math.max(0, Math.min(100, newY));

    // Update DOM for immediate feedback (60fps)
    dragTarget.style.left = `${newX}%`;
    dragTarget.style.top = `${newY}%`;
});

document.addEventListener('mouseup', (e) => {
    if (isDragging && dragTarget) {
        // Save final position to state
        const finalX = parseFloat(dragTarget.style.left);
        const finalY = parseFloat(dragTarget.style.top);
        
        const elIndex = appState.elements.findIndex(el => el.id === dragTarget.dataset.id);
        if (elIndex !== -1) {
            appState.elements[elIndex].x = finalX;
            appState.elements[elIndex].y = finalY;
        }
        saveToLocal();
    }
    isDragging = false;
    dragTarget = null;
});

// Touch support mapping to mouse events for mobile editing
DOM.layerElements.addEventListener('touchstart', (e) => {
    if(e.touches.length > 0) {
        const touch = e.touches[0];
        const mouseEvent = new MouseEvent('mousedown', { clientX: touch.clientX, clientY: touch.clientY, bubbles: true });
        e.target.dispatchEvent(mouseEvent);
    }
}, {passive: false});

document.addEventListener('touchmove', (e) => {
    if(isDragging && e.touches.length > 0) {
        const touch = e.touches[0];
        const mouseEvent = new MouseEvent('mousemove', { clientX: touch.clientX, clientY: touch.clientY, bubbles: true });
        document.dispatchEvent(mouseEvent);
    }
}, {passive: false});

document.addEventListener('touchend', (e) => {
    const mouseEvent = new MouseEvent('mouseup', { bubbles: true });
    document.dispatchEvent(mouseEvent);
});


// --- 5. EDITOR UI & DATA BINDING ---

function switchTab(tabId) {
    DOM.tabBtns.forEach(btn => {
        const isTarget = btn.dataset.tab === tabId;
        btn.classList.toggle('border-blue-500', isTarget);
        btn.classList.toggle('text-blue-400', isTarget);
        btn.classList.toggle('bg-slate-800/50', isTarget);
        btn.classList.toggle('border-transparent', !isTarget);
        btn.classList.toggle('text-slate-400', !isTarget);
    });

    DOM.tabGeneral.classList.toggle('hidden', tabId !== 'general');
    DOM.tabElement.classList.toggle('hidden', tabId !== 'element');
}

DOM.tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function selectElement(id) {
    selectedElementId = id;
    
    // Update Canvas Visuals
    document.querySelectorAll('.canvas-element').forEach(el => {
        el.classList.toggle('selected', el.dataset.id === id);
    });

    // Update Sidebar
    if (id) {
        const el = appState.elements.find(e => e.id === id);
        DOM.noSelMsg.classList.add('hidden');
        DOM.elControls.classList.remove('hidden');
        
        // Switch to element tab automatically
        switchTab('element');

        // Populate common values
        DOM.propColor.value = el.color;
        DOM.propSize.value = el.scale;
        DOM.valSize.innerText = `${parseFloat(el.scale).toFixed(1)}x`;
        DOM.propX.value = Math.round(el.x);
        DOM.propY.value = Math.round(el.y);

        // Toggle specific panels
        if (el.type === 'text') {
            DOM.ctrlsText.classList.remove('hidden');
            DOM.ctrlsTimer.classList.add('hidden');
            
            DOM.propContent.value = el.content;
            DOM.propFont.value = el.font;
            DOM.propWeight.value = el.weight;
            DOM.propTracking.value = el.letterSpacing || 0;
            
            // Align buttons
            document.querySelectorAll('.btn-align').forEach(btn => {
                btn.classList.toggle('bg-slate-600', btn.dataset.align === el.align);
                btn.classList.toggle('text-white', btn.dataset.align === el.align);
            });
        } else if (el.type === 'timer') {
            DOM.ctrlsText.classList.add('hidden');
            DOM.ctrlsTimer.classList.remove('hidden');
            DOM.propTimerLang.value = el.lang || 'es';
            
            // Style buttons
            document.querySelectorAll('.btn-timer-style').forEach(btn => {
                btn.classList.toggle('border-blue-500', btn.dataset.style === el.style);
                btn.classList.toggle('bg-slate-700', btn.dataset.style === el.style);
            });
        }
    } else {
        DOM.noSelMsg.classList.remove('hidden');
        DOM.elControls.classList.add('hidden');
    }
}

function updateSelectedElement(updates) {
    if (!selectedElementId) return;
    const elIndex = appState.elements.findIndex(e => e.id === selectedElementId);
    if (elIndex > -1) {
        appState.elements[elIndex] = { ...appState.elements[elIndex], ...updates };
        renderElements(); // Re-render canvas
        saveToLocal();
    }
}

// Bind General Inputs
DOM.inDate.addEventListener('change', (e) => { appState.config.targetDate = e.target.value; window.soundPlayed = false; renderElements(); saveToLocal(); });
DOM.inBgColor.addEventListener('input', (e) => { appState.background.color = e.target.value; renderBackground(); saveToLocal(); });
DOM.inBgSize.addEventListener('change', (e) => { appState.background.size = e.target.value; renderBackground(); saveToLocal(); });
DOM.inOverlayColor.addEventListener('input', (e) => { appState.background.overlayColor = e.target.value; renderBackground(); saveToLocal(); });
DOM.inOverlayOpacity.addEventListener('input', (e) => { appState.background.overlayOpacity = e.target.value; renderBackground(); saveToLocal(); });
DOM.inSound.addEventListener('change', (e) => { appState.config.soundEnabled = e.target.checked; saveToLocal(); });
DOM.inShowEndMsg.addEventListener('change', (e) => { 
    appState.config.showEndMessage = e.target.checked; 
    DOM.endMsgTextContainer.classList.toggle('hidden', !e.target.checked);
    renderElements(); 
    saveToLocal(); 
});
DOM.inEndMsgText.addEventListener('input', (e) => { 
    appState.config.endMessageText = e.target.value; 
    renderElements(); 
    saveToLocal(); 
});

// Bind Element Inputs
DOM.propContent.addEventListener('input', e => updateSelectedElement({ content: e.target.value }));
DOM.propFont.addEventListener('change', e => updateSelectedElement({ font: e.target.value }));
DOM.propWeight.addEventListener('change', e => updateSelectedElement({ weight: e.target.value }));
DOM.propColor.addEventListener('input', e => updateSelectedElement({ color: e.target.value }));
DOM.propSize.addEventListener('input', e => {
    DOM.valSize.innerText = `${parseFloat(e.target.value).toFixed(1)}x`;
    updateSelectedElement({ scale: e.target.value });
});
DOM.propTracking.addEventListener('input', e => updateSelectedElement({ letterSpacing: parseFloat(e.target.value) }));
DOM.propX.addEventListener('change', e => updateSelectedElement({ x: parseFloat(e.target.value) }));
DOM.propY.addEventListener('change', e => updateSelectedElement({ y: parseFloat(e.target.value) }));
DOM.btnAlignCenterX.addEventListener('click', () => {
    if (selectedElementId) {
        saveStateForUndo();
        updateSelectedElement({ x: 50 });
        DOM.propX.value = 50;
    }
});
DOM.btnAlignCenterY.addEventListener('click', () => {
    if (selectedElementId) {
        saveStateForUndo();
        updateSelectedElement({ y: 50 });
        DOM.propY.value = 50;
    }
});
DOM.propTimerLang.addEventListener('change', e => updateSelectedElement({ lang: e.target.value }));

document.querySelectorAll('.btn-align').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const align = e.currentTarget.dataset.align;
        updateSelectedElement({ align: align });
        selectElement(selectedElementId); // re-highlight correct button
    });
});

document.querySelectorAll('.btn-timer-style').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const style = e.currentTarget.dataset.style;
        updateSelectedElement({ style: style });
        selectElement(selectedElementId); // re-highlight correct button
    });
});

// Add New Text
DOM.btnAddText.addEventListener('click', () => {
    const newId = 'text-' + Date.now();
    appState.elements.push({
        id: newId,
        type: 'text',
        content: 'Nuevo Texto',
        font: 'Inter',
        weight: '600',
        color: '#ffffff',
        scale: 2,
        letterSpacing: 0,
        align: 'center',
        x: 50,
        y: 80 // place below
    });
    renderElements();
    selectElement(newId);
    saveToLocal();
});

// Delete Element
DOM.btnDeleteEl.addEventListener('click', () => {
    if(selectedElementId && appState.elements.length > 1) { // Avoid deleting the last element if possible, or allow it
        appState.elements = appState.elements.filter(el => el.id !== selectedElementId);
        selectElement(null);
        renderElements();
        saveToLocal();
    } else if (appState.elements.length <= 1) {
        showToast('Debe quedar al menos un elemento', 'error');
    }
});


// --- 6. IMAGE COMPRESSION & UPLOAD ---

function handleImageUpload(file) {
    if (!file) return;
    
    // Basic validation
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        showToast('Formato no soportado. Usa JPG, PNG o WebP.', 'error');
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            // Compress using canvas to avoid giant Base64 strings crashing localStorage
            const MAX_WIDTH = 1920;
            const MAX_HEIGHT = 1080;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > MAX_WIDTH) {
                    height *= MAX_WIDTH / width;
                    width = MAX_WIDTH;
                }
            } else {
                if (height > MAX_HEIGHT) {
                    width *= MAX_HEIGHT / height;
                    height = MAX_HEIGHT;
                }
            }

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            // Convert to webp for better compression
            const dataUrl = canvas.toDataURL('image/webp', 0.8);
            
            appState.background.image = dataUrl;
            renderBackground();
            saveToLocal();
            showToast('Fondo actualizado correctamente');
        }
        img.src = e.target.result;
    }
    reader.readAsDataURL(file);
}

DOM.inBgImage.addEventListener('change', (e) => handleImageUpload(e.target.files[0]));

DOM.btnRemoveBg.addEventListener('click', () => {
    appState.background.image = null;
    DOM.inBgImage.value = ''; // clear input
    renderBackground();
    saveToLocal();
    showToast('Fondo eliminado');
});

// Drag & Drop on whole body for images
document.body.addEventListener('dragover', (e) => {
    e.preventDefault();
    if(e.dataTransfer.types.includes('Files')) {
        document.body.classList.add('dragover');
    }
});
document.body.addEventListener('dragleave', (e) => {
    e.preventDefault();
    if(e.target.id === 'drop-overlay') {
        document.body.classList.remove('dragover');
    }
});
document.body.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
        handleImageUpload(e.dataTransfer.files[0]);
    }
});


// --- 7. UTILS & SYSTEM ---

function showToast(msg, type = 'success') {
    const colors = { success: 'bg-emerald-500', error: 'bg-red-500', warning: 'bg-amber-500', info: 'bg-blue-500' };
    const el = document.createElement('div');
    el.className = `${colors[type]} text-white px-4 py-2 rounded shadow-lg transform translate-x-full opacity-0 transition-all duration-300 flex items-center gap-2`;
    
    let icon = 'ph-check-circle';
    if(type === 'error') icon = 'ph-warning-circle';
    if(type === 'warning') icon = 'ph-warning';
    
    el.innerHTML = `<i class="ph ${icon}"></i> <span>${msg}</span>`;
    
    document.getElementById('toast-container').appendChild(el);
    
    // Animate in
    requestAnimationFrame(() => {
        el.classList.remove('translate-x-full', 'opacity-0');
    });
    
    // Remove after 3s
    setTimeout(() => {
        el.classList.add('translate-x-full', 'opacity-0');
        setTimeout(() => el.remove(), 300);
    }, 3000);
}

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playCountdownTick(second) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.type = 'sine';
    
    if (second === 0) {
        // Triumphant ending chime / chord
        osc.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
        gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.4, audioCtx.currentTime + 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 1.5);
    } else {
        // High pitched short warning tick
        const pitch = second <= 3 ? 1200 : 880; // Higher pitch for last 3 seconds
        osc.frequency.setValueAtTime(pitch, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.08);
    }
}

// Persistence
function saveToLocal() {
    try {
        localStorage.setItem('chronos_save', JSON.stringify(appState));
    } catch (e) {
        console.error("Storage limit reached", e);
        showToast('No se pudo guardar. Intenta una imagen más pequeña.', 'error');
    }
}

function loadFromLocal() {
    const saved = localStorage.getItem('chronos_save');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Simple validation to ensure structure exists
            if(parsed.elements && parsed.background && parsed.config) {
                appState = parsed;
            }
        } catch (e) { console.error("Parse error", e); }
    }
}

// Share link generation (Base64 encoding config without image)
DOM.btnShare.addEventListener('click', () => {
    // Create a shareable state minus the large image
    const shareState = JSON.parse(JSON.stringify(appState));
    shareState.background.image = null; 
    
    const encoded = btoa(encodeURIComponent(JSON.stringify(shareState)));
    const url = `${window.location.origin}${window.location.pathname}?c=${encoded}&view=true`;
    
    // Copy to clipboard fallback
    const textInput = document.createElement("textarea");
    textInput.value = url;
    document.body.appendChild(textInput);
    textInput.select();
    try {
        document.execCommand('copy');
        showToast('Enlace copiado al portapapeles');
    } catch (err) {
        showToast('Error al copiar el enlace', 'error');
    }
    document.body.removeChild(textInput);
});

// Check URL for shared config
function checkURLParams() {
    const params = new URLSearchParams(window.location.search);
    const configStr = params.get('c');
    if (configStr) {
        try {
            const parsed = JSON.parse(decodeURIComponent(atob(configStr)));
            if(parsed.elements && parsed.background && parsed.config) {
                // Preserve existing local background image if shared config has none
                if (!parsed.background.image && appState && appState.background && appState.background.image) {
                    parsed.background.image = appState.background.image;
                }
                
                appState = parsed;
                saveToLocal(); // Persist imported configuration
                showToast('Plantilla cargada desde URL', 'info');
                
                // Clean URL while keeping viewer parameter if active
                const cleanQuery = window.isViewer ? '?view=true' : '';
                window.history.replaceState({}, document.title, window.location.pathname + cleanQuery);
            }
        } catch (e) {
            showToast('Enlace inválido o corrupto', 'error');
        }
    }
}

// Fullscreen Mode
function toggleFullscreen() {
    isFullscreen = !isFullscreen;
    document.body.classList.toggle('is-fullscreen', isFullscreen);
    DOM.btnExitFullscreen.style.display = isFullscreen ? 'block' : 'none';
    
    if (isFullscreen) {
        selectElement(null); // Clear selection
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen();
        }
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
}

DOM.btnFullscreen.addEventListener('click', toggleFullscreen);
DOM.btnExitFullscreen.addEventListener('click', toggleFullscreen);

// Listen to ESC key or native fullscreen exit
document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isFullscreen) {
        toggleFullscreen(); // sync state if user pressed ESC
    }
});

DOM.btnSave.addEventListener('click', () => {
    saveToLocal();
    showToast('Diseño guardado en el navegador');
});

// Mobile Responsive Sidebar Toggling
const sidebarOverlay = document.getElementById('sidebar-overlay');
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const sidebar = document.getElementById('sidebar');

function toggleSidebar(show) {
    const shouldShow = show !== undefined ? show : sidebar.classList.contains('-translate-x-full');
    if (shouldShow) {
        sidebar.classList.remove('-translate-x-full');
        sidebarOverlay.classList.remove('hidden');
    } else {
        sidebar.classList.add('-translate-x-full');
        sidebarOverlay.classList.add('hidden');
    }
}

if (btnToggleSidebar) {
    btnToggleSidebar.addEventListener('click', () => toggleSidebar(true));
}
if (btnCloseSidebar) {
    btnCloseSidebar.addEventListener('click', () => toggleSidebar(false));
}
if (sidebarOverlay) {
    sidebarOverlay.addEventListener('click', () => toggleSidebar(false));
}

// Automatically close sidebar on element selection on small screens to let user view details
const originalSelectElement = selectElement;
selectElement = function(id) {
    originalSelectElement(id);
    // On small screens, keep sidebar open if editing an element, or let them manage it
    // If selecting null (clear selection), we can close the element tab sidebar on mobile
    if (!id && window.innerWidth < 768) {
        toggleSidebar(false);
    }
};

// Automatically push state to undo stack when user starts modifying a sidebar input
document.getElementById('sidebar').addEventListener('focusin', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        saveStateForUndo();
    }
});

// Helper to sync all UI controls in the sidebar with the current appState
function syncUIWithState() {
    DOM.inDate.value = appState.config.targetDate;
    DOM.inBgColor.value = appState.background.color;
    DOM.inBgSize.value = appState.background.size;
    DOM.inOverlayColor.value = appState.background.overlayColor;
    DOM.inOverlayOpacity.value = appState.background.overlayOpacity;
    DOM.inSound.checked = appState.config.soundEnabled;
    
    // Sync final message inputs
    DOM.inShowEndMsg.checked = appState.config.showEndMessage || false;
    DOM.inEndMsgText.value = appState.config.endMessageText || '¡YA ESTAMOS EN VIVO!';
    DOM.endMsgTextContainer.classList.toggle('hidden', !appState.config.showEndMessage);
    
    // Sync active element selection sidebar UI
    if (selectedElementId) {
        const stillExists = appState.elements.some(el => el.id === selectedElementId);
        if (stillExists) {
            selectElement(selectedElementId);
        } else {
            selectElement(null);
        }
    } else {
        selectElement(null);
    }
}

// Undo and Redo execution logic
function undo() {
    if (undoStack.length === 0) {
        showToast('Nada que deshacer', 'info');
        return;
    }
    const previous = undoStack.pop();
    redoStack.push(JSON.parse(JSON.stringify(appState)));
    appState = previous;
    
    syncUIWithState();
    renderBackground();
    renderElements();
    saveToLocal();
}

function redo() {
    if (redoStack.length === 0) {
        showToast('Nada que rehacer', 'info');
        return;
    }
    const next = redoStack.pop();
    undoStack.push(JSON.parse(JSON.stringify(appState)));
    appState = next;
    
    syncUIWithState();
    renderBackground();
    renderElements();
    saveToLocal();
}

// Keyboard Shortcuts: Copy, Paste, Delete, Undo, Redo
let copiedElement = null;

document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && (
        activeEl.tagName === 'INPUT' || 
        activeEl.tagName === 'TEXTAREA' || 
        activeEl.tagName === 'SELECT' || 
        activeEl.isContentEditable ||
        activeEl.closest('[contenteditable="true"]')
    );

    // Global Shortcuts (Bypassed when typing to preserve native text input behaviors)
    if (isTyping) {
        return;
    }
    
    const key = e.key.toLowerCase();
    const isCmdOrCtrl = e.ctrlKey || e.metaKey;

    // Undo (Ctrl + Z / Cmd + Z)
    if (isCmdOrCtrl && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
    }
    
    // Redo (Ctrl + Y / Cmd + Y) or (Ctrl + Shift + Z)
    if (isCmdOrCtrl && (key === 'y' || (e.shiftKey && key === 'z'))) {
        e.preventDefault();
        redo();
    }

    // Copy (Ctrl + C / Cmd + C)
    if (isCmdOrCtrl && key === 'c') {
        if (selectedElementId) {
            const el = appState.elements.find(item => item.id === selectedElementId);
            if (el) {
                copiedElement = JSON.parse(JSON.stringify(el));
            }
        }
    }
    
    // Paste (Ctrl + V / Cmd + V)
    if (isCmdOrCtrl && key === 'v') {
        if (copiedElement) {
            saveStateForUndo(); // Save state before paste
            const newElement = JSON.parse(JSON.stringify(copiedElement));
            newElement.id = newElement.type + '-' + Date.now();
            
            // Offset position slightly
            newElement.x = Math.min(95, newElement.x + 5);
            newElement.y = Math.min(95, newElement.y + 5);
            
            appState.elements.push(newElement);
            renderElements();
            selectElement(newElement.id);
            saveToLocal();
        }
    }
    
    // Delete selected element (Delete or Backspace)
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedElementId) {
            if (appState.elements.length > 1) {
                saveStateForUndo(); // Save state before delete
                appState.elements = appState.elements.filter(el => el.id !== selectedElementId);
                selectElement(null);
                renderElements();
                saveToLocal();
            } else {
                showToast('Debe quedar al menos un elemento', 'error');
            }
        }
    }
});

// Hook into add and delete button clicks to track history
DOM.btnAddText.addEventListener('click', () => {
    saveStateForUndo();
});
DOM.btnDeleteEl.addEventListener('click', () => {
    // History is handled since the click triggers state reduction
    saveStateForUndo();
});

// Reset design to default initial state
DOM.btnResetProject.addEventListener('click', () => {
    if (confirm('¿Estás seguro de que quieres restablecer el diseño? Se borrarán todos los cambios y volverá al estado inicial de fábrica.')) {
        saveStateForUndo(); // Save state so they can undo if clicked by accident
        appState = getDefaultState();
        window.soundPlayed = false;
        window.lastSpokenSecond = null;
        
        syncUIWithState();
        renderBackground();
        renderElements();
        saveToLocal();
        showToast('Diseño restablecido correctamente');
    }
});


// --- 8. INITIALIZATION ---

function init() {
    loadFromLocal();
    
    // Check if view mode parameter is present in URL FIRST, before checkURLParams cleans it
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'true' || params.has('view')) {
        document.body.classList.add('is-viewer');
        window.isViewer = true;
    }
    
    if (window.isViewer) {
        DOM.btnHelp.style.display = 'none';
    }
    
    checkURLParams();
    
    syncUIWithState();
    window.soundPlayed = false;

    renderBackground();
    renderElements();
    
    // Start Clock
    tick();
    timerInterval = setInterval(tick, 1000);
}

// Help Modal Events
const toggleHelpModal = (show) => {
    DOM.helpModal.classList.toggle('hidden', !show);
};
DOM.btnHelp.addEventListener('click', () => toggleHelpModal(true));
DOM.btnCloseHelp.addEventListener('click', () => toggleHelpModal(false));
DOM.btnCloseHelpConfirm.addEventListener('click', () => toggleHelpModal(false));
DOM.helpModal.addEventListener('click', (e) => {
    if (e.target === DOM.helpModal) toggleHelpModal(false);
});

// Listen to changes in other tabs (e.g. sync Editor changes to Live Projector screen in real-time)
window.addEventListener('storage', (e) => {
    if (e.key === 'chronos_save') {
        loadFromLocal();
        renderBackground();
        renderElements();
        if (!window.isViewer) {
            syncUIWithState();
        }
    }
});

// Start App
init();
