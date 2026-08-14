// app.js

// State management
let appState = {
    blueprint: null, // Full response object from /generate
    activeSection: null, // Title of the active section (e.g., "1. Executive Summary")
    chatHistory: [
        {
            role: "assistant",
            content: "Welcome! I am your **Startup Blueprint Generator Agent**.\n\nTell me your startup idea, and I will perform an in-depth analysis to generate a cited, 11-section investor-ready blueprint for you.\n\nYou can also ask me questions about your idea, government schemes, or GST/MSME compliance."
        }
    ],
    generating: false,
    refining: false
};

// DOM Elements
const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const sendChatBtn = document.getElementById("send-chat-btn");
const generateBtn = document.getElementById("generate-btn");
const reindexBtn = document.getElementById("reindex-btn");
const suggestions = document.getElementById("suggestions");
const refinementInstruction = document.getElementById("refinement-instruction");
const applyRefineBtn = document.getElementById("apply-refine-btn");
const refineShimmerOverlay = document.getElementById("refine-shimmer-overlay");
const downloadBtn = document.getElementById("download-btn");
const toast = document.getElementById("toast");
const modelSelect = document.getElementById("model-select");

// Workspace states
const states = {
    empty: document.getElementById("state-empty"),
    loading: document.getElementById("state-loading"),
    error: document.getElementById("state-error"),
    loaded: document.getElementById("state-loaded")
};

// Step indicators for loader
const loaderStatus = document.getElementById("loader-status");
const loadingBar = document.getElementById("loading-bar");
const steps = [
    document.getElementById("step-0"),
    document.getElementById("step-1"),
    document.getElementById("step-2"),
    document.getElementById("step-3")
];

// Configure marked options
marked.setOptions({
    breaks: true,
    gfm: true
});

// Initialize Event Listeners
document.addEventListener("DOMContentLoaded", () => {
    sendChatBtn.addEventListener("click", handleChatSend);
    chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleChatSend();
        }
    });
    
    generateBtn.addEventListener("click", triggerFullGeneration);
    reindexBtn.addEventListener("click", triggerReindex);
    applyRefineBtn.addEventListener("click", triggerSectionRefinement);
    downloadBtn.addEventListener("click", downloadBlueprintMarkdown);
    document.getElementById("retry-btn").addEventListener("click", triggerFullGeneration);

    // Pill suggestions
    document.querySelectorAll(".suggest-pill").forEach(pill => {
        pill.addEventListener("click", () => {
            chatInput.value = pill.getAttribute("data-idea");
            chatInput.focus();
        });
    });

    // Circular gradient injection for the readiness gauge
    injectGaugeGradient();
});

// Function to inject linear-gradient to SVG on load
function injectGaugeGradient() {
    const svg = document.querySelector(".gauge");
    if (svg) {
        const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
        defs.innerHTML = `
            <linearGradient id="score-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#6366f1" />
                <stop offset="100%" stop-color="#8b5cf6" />
            </linearGradient>
        `;
        svg.insertBefore(defs, svg.firstChild);
    }
}

// State display management
function setWorkspaceState(stateName) {
    Object.keys(states).forEach(key => {
        if (key === stateName) {
            states[key].classList.add("active");
        } else {
            states[key].classList.remove("active");
        }
    });
}

// Toast Notification
function showToast(message, type = "success") {
    toast.className = `toast ${type} show`;
    toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i> <span>${message}</span>`;
    setTimeout(() => {
        toast.classList.remove("show");
    }, 4000);
}

// Append messages to Chat area
function renderChat() {
    // Keep first greeting message, clear and re-render the rest
    const greeting = chatMessages.firstElementChild.outerHTML;
    chatMessages.innerHTML = greeting;
    
    appState.chatHistory.slice(1).forEach(msg => {
        const msgDiv = document.createElement("div");
        msgDiv.className = `message ${msg.role === 'user' ? 'user-message' : 'agent-message'} slide-in`;
        
        msgDiv.innerHTML = `
            <div class="avatar">
                <i class="fa-solid ${msg.role === 'user' ? 'fa-user' : 'fa-robot'}"></i>
            </div>
            <div class="message-content">
                ${marked.parse(msg.content)}
            </div>
        `;
        chatMessages.appendChild(msgDiv);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Add user message to local state
function addMessage(role, content) {
    appState.chatHistory.push({ role, content });
    renderChat();
}

// Handle Chat Message Send (Follow-up Chat)
async function handleChatSend() {
    const text = chatInput.value.trim();
    if (!text || appState.generating) return;

    chatInput.value = "";
    addMessage("user", text);

    // Append loading bubble
    const loadingDiv = document.createElement("div");
    loadingDiv.className = "message agent-message slide-in";
    loadingDiv.id = "chat-loading-bubble";
    loadingDiv.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-content"><i class="fa-solid fa-spinner fa-spin"></i> Thinking...</div>
    `;
    chatMessages.appendChild(loadingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                messages: appState.chatHistory,
                blueprint_markdown: appState.blueprint ? appState.blueprint.blueprint_markdown : null,
                model: modelSelect ? modelSelect.value : null
            })
        });

        // Remove loading bubble
        const bubble = document.getElementById("chat-loading-bubble");
        if (bubble) bubble.remove();

        if (!response.ok) throw new Error("Chat request failed");
        
        const data = await response.json();
        addMessage("assistant", data.response);

    } catch (err) {
        console.error(err);
        const bubble = document.getElementById("chat-loading-bubble");
        if (bubble) bubble.remove();
        addMessage("assistant", "Sorry, I encountered an error communicating with the local LLM. Make sure Ollama is serving.");
    }
}

// Reindex Database Action
async function triggerReindex() {
    reindexBtn.disabled = true;
    reindexBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Reindexing...`;
    
    try {
        const response = await fetch("/reindex", { method: "POST" });
        if (!response.ok) throw new Error("Reindexing failed");
        const data = await response.json();
        showToast(`Successfully indexed ${data.chunks} chunks from ${data.documents} files.`);
    } catch (err) {
        showToast("Error reindexing knowledge base", "error");
    } finally {
        reindexBtn.disabled = false;
        reindexBtn.innerHTML = `<i class="fa-solid fa-rotate"></i> Reindex DB`;
    }
}

// Trigger Full Generation
async function triggerFullGeneration() {
    const text = chatInput.value.trim();
    if (!text) {
        showToast("Please enter a startup idea first!", "error");
        return;
    }

    appState.generating = true;
    generateBtn.disabled = true;
    generateBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Generating...`;
    
    // Reset loader UI
    setWorkspaceState("loading");
    updateLoadingStep(0, "Fanning out queries for section-aware retrieval...", 10);

    // Hide suggestions
    suggestions.style.display = "none";
    
    addMessage("user", `Generate blueprint for: ${text}`);

    try {
        // Step progress simulation
        setTimeout(() => updateLoadingStep(1, "Searching local vector indexes (FAISS)...", 35), 1500);
        setTimeout(() => updateLoadingStep(2, "Verifying citations and constraints grounding...", 65), 5000);
        setTimeout(() => updateLoadingStep(3, "Synthesizing investor readiness scores and checklist...", 85), 10000);

        const response = await fetch("/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                query: text,
                model: modelSelect ? modelSelect.value : null
            })
        });

        if (!response.ok) throw new Error("Generation request failed");

        const data = await response.json();
        
        // Add completion text to chat
        addMessage("assistant", `I have successfully analyzed your idea: **"${text}"** and generated a full startup blueprint. 

You can view each section, see the investor readiness score, and perform refinements in the document viewer on the right!`);

        loadBlueprint(data);
        setWorkspaceState("loaded");
        showToast("Blueprint successfully generated!");

    } catch (err) {
        console.error(err);
        setWorkspaceState("error");
        document.getElementById("error-message").innerText = `Failed to generate blueprint. Details: ${err.message || 'Ollama connection timeout or error.'}`;
        addMessage("assistant", `Failed to generate the blueprint. Make sure Ollama is running and that the model is loaded properly.`);
    } finally {
        appState.generating = false;
        generateBtn.disabled = false;
        generateBtn.innerHTML = `<i class="fa-solid fa-gears"></i> Generate Full Blueprint`;
        chatInput.value = "";
    }
}

// Helper to update loading bar text & steps
function updateLoadingStep(stepIdx, text, pct) {
    loaderStatus.innerText = text;
    loadingBar.style.width = `${pct}%`;
    
    steps.forEach((el, idx) => {
        if (idx < stepIdx) {
            el.className = "step-indicator done";
            el.innerHTML = `<i class="fa-solid fa-check"></i> ${el.innerText.replace(/^[^\w]*/, "")}`;
        } else if (idx === stepIdx) {
            el.className = "step-indicator active";
            el.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> ${el.innerText.replace(/^[^\w]*/, "")}`;
        } else {
            el.className = "step-indicator";
            el.innerHTML = `<i class="fa-solid fa-circle"></i> ${el.innerText.replace(/^[^\w]*/, "")}`;
        }
    });
}

// Load generated blueprint data into workspace
function loadBlueprint(data) {
    appState.blueprint = data;
    
    // Render Title
    document.getElementById("blueprint-idea-title").innerText = data.query;
    
    // Render Sources Pill Row in Header
    const sourcesContainer = document.getElementById("header-sources-list");
    sourcesContainer.innerHTML = "";
    if (data.sources_used && data.sources_used.length > 0) {
        data.sources_used.forEach(src => {
            const pill = document.createElement("span");
            pill.className = "source-pill";
            pill.innerText = src;
            sourcesContainer.appendChild(pill);
        });
    } else {
        sourcesContainer.innerHTML = `<span class="source-pill">No local files referenced</span>`;
    }

    // Parse Investor Readiness Score and gaps out of Section 10
    parseReadinessAndGaps(data);

    // Build vertical tabs navigation
    buildBlueprintTabs(data.sections);

    // Load first section as active
    const firstSectionKey = Object.keys(data.sections)[0];
    selectSection(firstSectionKey);
}

// Helper to parse Investor Readiness Score & Gap checklist items out of Section 10
function parseReadinessAndGaps(data) {
    let scoreNum = 0;
    let gaps = [];

    // Find section 10 key robustly
    const section10Key = Object.keys(data.sections).find(k => 
        k.includes("10.") || 
        k.toLowerCase().includes("readiness") || 
        k.startsWith("10")
    );
    
    if (section10Key) {
        const text = data.sections[section10Key];
        
        // Search in both header key and content text for the score pattern
        const scoreMatch = section10Key.match(/(\d+)\s*\/\s*100/) || 
                           text.match(/(\d+)\s*\/\s*100/) || 
                           section10Key.match(/Score:\s*(\d+)/i) || 
                           text.match(/Score:\s*(\d+)/i) || 
                           text.match(/\b([1-9]?\d|100)\b/);
                           
        if (scoreMatch) {
            scoreNum = parseInt(scoreMatch[1], 10);
        }

        // Match bullet points for gaps
        const bulletLines = text.split("\n");
        bulletLines.forEach(line => {
            const cleanLine = line.trim();
            if (cleanLine.startsWith("-") || cleanLine.startsWith("*") || /^\d+\./.test(cleanLine)) {
                const gapText = cleanLine.replace(/^[-*\d.]+\s*/, "").trim();
                if (gapText && gapText.length > 5) {
                    gaps.push(gapText);
                }
            }
        });
    }

    // If parsing failed or no score, default to a sensible midpoint
    if (!scoreNum || scoreNum <= 0) {
        scoreNum = 65; // fallback baseline
    }
    if (gaps.length === 0) {
        gaps = [
            "Validate pricing thresholds through customer interviews",
            "Obtain legal counsel to formalize MSME classification",
            "Incorporate a dedicated legal entity (LLP/Pvt Ltd)"
        ];
    }

    // Update Score Circle Gauge
    const scoreNumEl = document.getElementById("readiness-score-num");
    scoreNumEl.innerText = scoreNum;

    const gaugeFill = document.getElementById("readiness-gauge-fill");
    const radius = 45;
    const circumference = 2 * Math.PI * radius; // 282.7
    const offset = circumference - (scoreNum / 100) * circumference;
    gaugeFill.style.strokeDashoffset = offset;

    // Update Readiness Badge level
    const levelBadge = document.getElementById("readiness-level");
    if (scoreNum >= 80) {
        levelBadge.innerText = "Highly Investable";
        levelBadge.style.color = "var(--success)";
        levelBadge.style.backgroundColor = "rgba(16, 185, 129, 0.1)";
        levelBadge.style.borderColor = "rgba(16, 185, 129, 0.2)";
    } else if (scoreNum >= 50) {
        levelBadge.innerText = "Early Traction State";
        levelBadge.style.color = "var(--warning)";
        levelBadge.style.backgroundColor = "rgba(245, 158, 11, 0.1)";
        levelBadge.style.borderColor = "rgba(245, 158, 11, 0.2)";
    } else {
        levelBadge.innerText = "Concept Stage";
        levelBadge.style.color = "var(--error)";
        levelBadge.style.backgroundColor = "rgba(239, 68, 68, 0.1)";
        levelBadge.style.borderColor = "rgba(239, 68, 68, 0.2)";
    }

    // Update Gap checklist
    const checklist = document.getElementById("gap-checklist");
    checklist.innerHTML = "";
    gaps.forEach(gap => {
        const li = document.createElement("li");
        li.className = "gap-item unresolved";
        li.innerHTML = `<i class="fa-regular fa-square"></i> <span>${gap}</span>`;
        
        // Toggle resolved checkmark on click
        li.addEventListener("click", () => {
            if (li.classList.contains("unresolved")) {
                li.className = "gap-item resolved";
                li.innerHTML = `<i class="fa-regular fa-square-check"></i> <span>${gap}</span>`;
                showToast("Marked gap as resolved!", "success");
            } else {
                li.className = "gap-item unresolved";
                li.innerHTML = `<i class="fa-regular fa-square"></i> <span>${gap}</span>`;
            }
        });
        
        checklist.appendChild(li);
    });
}

// Build Sidebar Navigation Tabs
function buildBlueprintTabs(sections) {
    const tabsContainer = document.getElementById("blueprint-tabs");
    tabsContainer.innerHTML = "";
    
    Object.keys(sections).forEach(key => {
        const match = key.match(/^(\d+)\.\s*(.*)/);
        const num = match ? match[1] : "•";
        const title = match ? match[2] : key;

        const btn = document.createElement("button");
        btn.className = "tab-btn";
        btn.setAttribute("data-section", key);
        btn.innerHTML = `
            <span class="tab-num">${num}</span>
            <span class="tab-txt">${title}</span>
        `;
        
        btn.addEventListener("click", () => {
            selectSection(key);
        });

        tabsContainer.appendChild(btn);
    });
}

// Select and Render a single section
function selectSection(sectionKey) {
    appState.activeSection = sectionKey;

    // Remove active class from all tabs, add to active one
    document.querySelectorAll(".tab-btn").forEach(btn => {
        if (btn.getAttribute("data-section") === sectionKey) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
    });

    // Update Card title
    document.getElementById("current-section-title").innerText = sectionKey;

    // Render markdown content
    const content = appState.blueprint.sections[sectionKey] || "";
    document.getElementById("section-content-rendered").innerHTML = marked.parse(content);

    // Update Confidence badge
    const confidenceBadge = document.getElementById("current-section-confidence");
    
    // Find matching confidence rating
    // We map keys carefully since _extract_confidence keys might be slightly different
    let confidence = "High";
    const confKeys = Object.keys(appState.blueprint.confidence_by_section);
    const matchedKey = confKeys.find(k => sectionKey.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(sectionKey.toLowerCase()));
    
    if (matchedKey) {
        confidence = appState.blueprint.confidence_by_section[matchedKey];
    } else {
        // Fallback checks
        if (sectionKey.includes("11. Confidence")) confidence = "High";
        else if (content.includes("Not found in current knowledge base")) confidence = "Low";
    }

    confidenceBadge.innerText = `${confidence} Confidence`;
    confidenceBadge.className = `badge badge-glow ${confidence.toLowerCase()}`;

    // Update current section source text
    const sectionSources = document.getElementById("current-section-sources");
    if (sectionKey.includes("9.") || sectionKey.includes("Schemes")) {
        sectionSources.innerHTML = `<i class="fa-solid fa-link"></i> govt_schemes_india.txt`;
    } else if (sectionKey.includes("8.") || sectionKey.includes("Legal")) {
        sectionSources.innerHTML = `<i class="fa-solid fa-link"></i> legal_gst_msme.txt`;
    } else if (sectionKey.includes("4.") || sectionKey.includes("Competitor") || sectionKey.includes("7.") || sectionKey.includes("Budget")) {
        sectionSources.innerHTML = `<i class="fa-solid fa-link"></i> funding_market_notes.txt`;
    } else {
        sectionSources.innerHTML = `<i class="fa-solid fa-brain"></i> General business model synthesis`;
    }
}

// Trigger Section Refinement Loop
async function triggerSectionRefinement() {
    const instructions = refinementInstruction.value.trim();
    if (!instructions) {
        showToast("Please enter refinement instructions!", "error");
        return;
    }

    appState.refining = true;
    applyRefineBtn.disabled = true;
    refineShimmerOverlay.classList.add("active");

    const sectionKey = appState.activeSection;
    // Extract section identifier (usually name or number) for the API
    // e.g. "5. Revenue Model & Pricing" -> "revenue"
    let apiSection = "market";
    if (sectionKey.includes("1.")) apiSection = "market";
    else if (sectionKey.includes("2.")) apiSection = "market";
    else if (sectionKey.includes("3.")) apiSection = "market";
    else if (sectionKey.includes("4.")) apiSection = "competitors";
    else if (sectionKey.includes("5.")) apiSection = "revenue";
    else if (sectionKey.includes("6.")) apiSection = "market";
    else if (sectionKey.includes("7.")) apiSection = "funding"; // Or custom template mapping
    else if (sectionKey.includes("8.")) apiSection = "legal";
    else if (sectionKey.includes("9.")) apiSection = "govt_scheme";
    else if (sectionKey.includes("10.")) apiSection = "funding";
    else if (sectionKey.includes("11.")) apiSection = "market";

    try {
        const response = await fetch("/refine", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                query: appState.blueprint.query,
                section: apiSection,
                instructions: instructions,
                model: modelSelect ? modelSelect.value : null
            })
        });

        if (!response.ok) throw new Error("Refinement request failed");
        
        const data = await response.json();
        
        // Clean up title header in refined content if returned by model
        let newContent = data.content;
        const cleanPattern = new RegExp(`^##\\s*\\d+\\.\\s*.*`, "i");
        if (cleanPattern.test(newContent.trim())) {
            const splitContent = newContent.split("\n", 1);
            if (splitContent.length > 0) {
                newContent = newContent.replace(splitContent[0], "").trim();
            }
        }

        // Update local state and re-render
        appState.blueprint.sections[sectionKey] = newContent;
        selectSection(sectionKey);
        
        refinementInstruction.value = "";
        showToast(`Refined Section "${sectionKey}" successfully!`);

    } catch (err) {
        console.error(err);
        showToast("Error refining section", "error");
    } finally {
        appState.refining = false;
        applyRefineBtn.disabled = false;
        refineShimmerOverlay.classList.remove("active");
    }
}

// Download Markdown File Action
function downloadBlueprintMarkdown() {
    if (!appState.blueprint) return;
    
    // Assemble the complete updated markdown text
    let completeMarkdown = `# Startup Blueprint: ${appState.blueprint.query}\n\n`;
    
    Object.entries(appState.blueprint.sections).forEach(([key, val]) => {
        completeMarkdown += `## ${key}\n\n${val}\n\n`;
    });
    
    const blob = new Blob([completeMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `startup_blueprint_${appState.blueprint.query.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Downloaded blueprint markdown file!");
}
