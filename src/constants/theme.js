// Z Typers Design System & Comprehensive Typing Paragraph Library
export const theme = {
    colors: {
        bg: {
            primary: '#0a0e1a',
            secondary: '#111827',
            card: 'rgba(17, 24, 39, 0.8)',
            glass: 'rgba(255, 255, 255, 0.05)',
            glassBorder: 'rgba(255, 255, 255, 0.1)',
            hover: 'rgba(255, 255, 255, 0.08)',
        },
        accent: {
            primary: '#00d4ff',
            secondary: '#7c3aed',
            gradient: 'linear-gradient(135deg, #00d4ff 0%, #7c3aed 100%)',
            gradientHover: 'linear-gradient(135deg, #00b8e6 0%, #6d28d9 100%)',
            success: '#10b981',
            warning: '#f59e0b',
            danger: '#ef4444',
            info: '#3b82f6',
        },
        text: {
            primary: '#f9fafb',
            secondary: '#9ca3af',
            muted: '#6b7280',
            accent: '#00d4ff',
        },
        typing: {
            correct: '#10b981',
            incorrect: '#ef4444',
            current: '#00d4ff',
            pending: '#4b5563',
            cursor: '#00d4ff',
        },
        rank: {
            gold: '#fbbf24',
            silver: '#94a3b8',
            bronze: '#d97706',
        },
    },
    fonts: {
        primary: "'Inter', sans-serif",
        mono: "'JetBrains Mono', monospace",
        display: "'Outfit', sans-serif",
    },
    radius: {
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        full: '9999px',
    },
    shadow: {
        sm: '0 2px 8px rgba(0, 0, 0, 0.3)',
        md: '0 4px 16px rgba(0, 0, 0, 0.4)',
        lg: '0 8px 32px rgba(0, 0, 0, 0.5)',
        glow: '0 0 20px rgba(0, 212, 255, 0.3)',
        glowPurple: '0 0 20px rgba(124, 58, 237, 0.3)',
    },
};

export const PARAGRAPH_CATEGORIES = [
    { id: 'all', label: '🌐 All Topics' },
    { id: 'tech', label: '💻 Tech & AI' },
    { id: 'motivation', label: '💡 Motivation & Quotes' },
    { id: 'science', label: '🌿 Science & Nature' },
    { id: 'stories', label: '📖 Stories & Literature' },
    { id: 'business', label: '💼 Business & Economy' },
    { id: 'drills', label: '🎯 Speed Drills & Punctuation' },
];

export const PARAGRAPH_LENGTHS = [
    { id: 'any', label: '⚡ Any Length', minWords: 0, maxWords: 9999 },
    { id: 'short', label: '🔹 Short (~30w)', minWords: 15, maxWords: 40 },
    { id: 'medium', label: '🔸 Medium (~60w)', minWords: 41, maxWords: 85 },
    { id: 'long', label: '🔷 Long (~120w)', minWords: 86, maxWords: 160 },
    { id: 'marathon', label: '🏆 Marathon (200w+)', minWords: 161, maxWords: 9999 },
];

// Helper to count words
export const countWords = (str) => {
    if (!str) return 0;
    return str.trim().split(/\s+/).filter(Boolean).length;
};

// ════════════════════ MASTER STRUCTURED PARAGRAPH POOL ════════════════════
export const PARAGRAPH_LIBRARY = [
    // ── EASY SHORT ──
    {
        id: 'es_1',
        text: "The sun is shining bright today. The sky is blue and clear. Birds are singing happily in the tall green trees. It is a wonderful day to go outside.",
        difficulty: 'easy',
        category: 'science',
    },
    {
        id: 'es_2',
        text: "I love to read story books in my free time. Reading helps me learn new words and think clearly. My favorite book is about space exploration and astronauts.",
        difficulty: 'easy',
        category: 'stories',
    },
    {
        id: 'es_3',
        text: "Computers are used in schools, banks, and offices. They help us complete our work faster. We can write documents, draw colorful art, and send instant messages.",
        difficulty: 'easy',
        category: 'tech',
    },
    {
        id: 'es_4',
        text: "Believe in yourself and your abilities. Every small effort you make today builds a brighter future tomorrow. Keep practicing and never give up on your goals.",
        difficulty: 'easy',
        category: 'motivation',
    },
    {
        id: 'es_5',
        text: "A cup of warm milk and fresh fruits every morning keeps your body energetic. Good nutrition and sound sleep are the two best medicines for a healthy mind.",
        difficulty: 'easy',
        category: 'science',
    },
    {
        id: 'es_6',
        text: "Fast typists keep their eyes on the screen and their fingers on the home row keys: A, S, D, F, J, K, L, and semicolon. Rhythm and accuracy build true speed.",
        difficulty: 'easy',
        category: 'drills',
    },

    // ── EASY MEDIUM ──
    {
        id: 'em_1',
        text: "My family lives in a peaceful town near the river. We have a small garden filled with colorful roses, sunflowers, and jasmine. Every morning, I water the plants and listen to the sweet chirping of birds. Living close to nature brings quiet joy and calmness to everyone.",
        difficulty: 'easy',
        category: 'stories',
    },
    {
        id: 'em_2',
        text: "Trees are the true lungs of our planet. They absorb carbon dioxide from the air and give us clean oxygen to breathe. They also provide shade on hot summer afternoons and sweet fruits for birds and animals. Planting more green trees is our duty to protect mother earth.",
        difficulty: 'easy',
        category: 'science',
    },
    {
        id: 'em_3',
        text: "Smartphones have changed the way we communicate with friends and family across the globe. With a simple tap on the screen, we can make high definition video calls, share pictures, and search for information instantly. Technology has truly made the world feel like a single neighborhood.",
        difficulty: 'easy',
        category: 'tech',
    },
    {
        id: 'em_4',
        text: "Practice makes a person perfect. When you type every single day for just fifteen minutes, your fingers automatically learn where every letter is located on the keyboard. Focus first on typing with zero mistakes, and you will notice that your words per minute speed will naturally double.",
        difficulty: 'easy',
        category: 'drills',
    },
    {
        id: 'em_5',
        text: "India celebrates many colorful festivals with enthusiasm and warmth. Diwali brings shining oil lamps and sweets, Holi brings vibrant colors and joy, while Eid and Christmas bring sharing and unity. These festivals remind us that love, brotherhood, and harmony are the greatest treasures of human life.",
        difficulty: 'easy',
        category: 'stories',
    },

    // ── EASY LONG ──
    {
        id: 'el_1',
        text: "The sun rises every morning in the eastern sky and brings a brand new day full of fresh opportunities. The golden rays light up the fields where farmers work hard to grow crops for everyone. Children wake up early, brush their teeth, eat a healthy breakfast, and pack their school bags with excitement. In the classroom, they learn mathematics, science, literature, and art with their teachers. During recess, they share lunch boxes and play games in the playground. Learning to read and write with speed gives students confidence to express their thoughts clearly. When evening comes, families sit together, share stories about their day, and enjoy a warm dinner. Life is a beautiful journey when we cultivate kindness, help those in need, and work sincerely toward our dreams.",
        difficulty: 'easy',
        category: 'stories',
    },
    {
        id: 'el_2',
        text: "Clean water is one of the most precious gifts of nature. Every living creature on this planet, from the smallest ant to the largest blue whale, needs fresh water to survive and thrive. Rivers, lakes, and underground wells provide the water we drink, cook with, and use for farming. Unfortunately, pollution and wastage threaten our water resources. Turning off running taps, fixing leaky pipes, and harvesting rainwater during the monsoon are simple steps that every household can adopt. When we protect our rivers and keep our water bodies clean, we protect our own health and safeguard the future of coming generations.",
        difficulty: 'easy',
        category: 'science',
    },

    // ── MEDIUM SHORT ──
    {
        id: 'ms_1',
        text: "The quick brown fox jumps over the lazy dog. This famous sentence contains every letter in the English alphabet, making it the perfect benchmark for testing typing speed, keyboard switches, and finger coordination.",
        difficulty: 'medium',
        category: 'drills',
    },
    {
        id: 'ms_2',
        text: "Success is not an accident. It is hard work, perseverance, continuous learning, sacrifice, and most of all, love of what you are doing or learning to do. Great achievements take time and dedication.",
        difficulty: 'medium',
        category: 'motivation',
    },
    {
        id: 'ms_3',
        text: "Cloud computing allows companies to store data and run applications on remote servers instead of local hard drives. This flexibility lowers infrastructure costs and allows teams to collaborate seamlessly from any location worldwide.",
        difficulty: 'medium',
        category: 'tech',
    },
    {
        id: 'ms_4',
        text: "Compound interest is the eighth wonder of the world. He who understands it, earns it; he who does not, pays it. Small disciplined investments made early in life create remarkable financial independence over decades.",
        difficulty: 'medium',
        category: 'business',
    },
    {
        id: 'ms_5',
        text: "The human eye can distinguish approximately ten million different colors. Working in harmony with the brain's visual cortex, vision processes light waves into vivid three-dimensional images with breathtaking clarity and depth.",
        difficulty: 'medium',
        category: 'science',
    },

    // ── MEDIUM MEDIUM ──
    {
        id: 'mm_1',
        text: "Software programming is fundamentally the art of translating human logic into structured instructions that computers can execute. Every modern digital application, from mobile games to banking portals, is built upon clean algorithms and data structures. Becoming a skilled developer requires patience, analytical curiosity, and the resilience to debug complex problems step by step.",
        difficulty: 'medium',
        category: 'tech',
    },
    {
        id: 'mm_2',
        text: "Digital transformation is reshaping global commerce at an unprecedented pace. Traditional retail businesses are integrating online storefronts, automated payment gateways, and real-time inventory tracking to meet the expectations of modern consumers. Organizations that embrace continuous innovation remain resilient against market disruptions.",
        difficulty: 'medium',
        category: 'business',
    },
    {
        id: 'mm_3',
        text: "The human brain contains approximately eighty-six billion neurons interconnected by trillions of synaptic pathways. Neuroscientists have discovered that the brain possesses remarkable neuroplasticity, meaning it can continuously adapt, reorganize its neural circuits, and master new cognitive skills at any age through dedicated practice.",
        difficulty: 'medium',
        category: 'science',
    },
    {
        id: 'mm_4',
        text: "Discipline is the bridge between goals and accomplishment. Motivation may spark your desire to begin a new endeavor, but only consistent daily habit will carry you across the finish line. When you practice typing with deliberate focus on accuracy, your speed will naturally accelerate without extra strain.",
        difficulty: 'medium',
        category: 'motivation',
    },
    {
        id: 'mm_5',
        text: "Renewable energy technologies like solar photovoltaics and offshore wind turbines are rapidly declining in cost while expanding in efficiency. Countries around the globe are investing heavily in clean energy grids to reduce carbon emissions, combat global warming, and secure sustainable power for future generations.",
        difficulty: 'medium',
        category: 'science',
    },
    {
        id: 'mm_6',
        text: "Typing drill #2026: Include numbers and punctuation marks! Price: $49.99/unit; Discount: 15% off; Order ID #Z-98765. Ensure you reach 100% precision when alternating between shift keys, numbers, and capital letters without pausing.",
        difficulty: 'medium',
        category: 'drills',
    },

    // ── MEDIUM LONG ──
    {
        id: 'ml_1',
        text: "The revolution in digital technology has fundamentally transformed how human beings communicate, create value, and acquire knowledge. Only a few decades ago, computers were massive mainframes reserved strictly for specialized research laboratories and large enterprises. Today, high-performance smartphones fit inside our pockets, carrying computational power millions of times greater than the systems that guided the Apollo lunar missions. Cloud platforms and high-speed fiber internet connect billions of individuals across continents in real time, making global collaboration effortless. However, this hyper-connected era also presents new responsibilities, including data privacy preservation, cybersecurity vigilance, and managing information overload. Mastering touch typing empowers digital professionals to express complex ideas at the speed of thought.",
        difficulty: 'medium',
        category: 'tech',
    },
    {
        id: 'ml_2',
        text: "Leadership is not about holding a title or exercising authority over others; it is about inspiring trust, fostering collaboration, and empowering team members to achieve their highest potential. Exceptional leaders listen with empathy, communicate their vision with crystal clarity, and maintain steady composure during challenging crises. They view mistakes as valuable opportunities for growth and encourage calculated risk-taking. In today's dynamic global marketplace, the most successful organizations are those that cultivate an inclusive culture where diverse perspectives are celebrated, continuous learning is rewarded, and ethical integrity remains non-negotiable.",
        difficulty: 'medium',
        category: 'business',
    },

    // ── HARD SHORT ──
    {
        id: 'hs_1',
        text: "Quantum superposition enables qubits to embody simultaneous linear combinations of orthogonal basis states |0⟩ and |1⟩, facilitating exponential computational parallelism across non-deterministic algorithmic spaces.",
        difficulty: 'hard',
        category: 'tech',
    },
    {
        id: 'hs_2',
        text: "The philosophical dichotomy between deterministic materialism and phenomenological existentialism hinges on whether human agency constitutes an authentic metaphysical reality or merely an epiphenomenal illusion.",
        difficulty: 'hard',
        category: 'motivation',
    },
    {
        id: 'hs_3',
        text: "Asymmetrical cryptographic protocols depend upon computationally intractable mathematical conjectures, predominantly modular exponentiation over finite Galois fields and discrete elliptic curve logarithms.",
        difficulty: 'hard',
        category: 'drills',
    },
    {
        id: 'hs_4',
        text: "Macroeconomic equilibrium analysis necessitates simultaneous evaluation of aggregate supply inelasticity, liquidity preference shifts, and sovereign yield curve inversions during inflationary tightening cycles.",
        difficulty: 'hard',
        category: 'business',
    },

    // ── HARD MEDIUM ──
    {
        id: 'hm_1',
        text: "Artificial intelligence models powered by transformer architectures rely on multi-head self-attention mechanisms to compute contextual vector embeddings across extensive sequence lengths. By optimizing multi-dimensional loss landscapes using stochastic gradient descent, deep neural networks discover subtle semantic relationships, synthesize natural language dialogues, and perform complex multimodal reasoning tasks.",
        difficulty: 'hard',
        category: 'tech',
    },
    {
        id: 'hm_2',
        text: "Epigenetic modifications, including cytosine methylation and post-translational histone acetylation, orchestrate spatial gene expression without altering underlying nucleotide sequences. Environmental stressors, biochemical signals, and metabolic factors modulate chromatin accessibility, thereby regulating cellular differentiation and transgenerational phenotypic plasticity.",
        difficulty: 'hard',
        category: 'science',
    },
    {
        id: 'hm_3',
        text: "Decentralized consensus mechanisms in distributed ledger protocols leverage cryptographic proof algorithms to eliminate single points of failure across Byzantine fault-tolerant networks. By enforcing deterministic state transitions across heterogeneous peer nodes, immutable smart contracts facilitate trustless decentralized financial ecosystems.",
        difficulty: 'hard',
        category: 'tech',
    },
    {
        id: 'hm_4',
        text: "High-precision typing challenge: Syntax = function calculateROI(cost: number = 10500, rev: number = 18950): { net: number, margin: string } => { const net = rev - cost; return { net, margin: `${((net / rev) * 100).toFixed(2)}%` }; }; Verify every brace and symbol!",
        difficulty: 'hard',
        category: 'drills',
    },

    // ── HARD LONG & MARATHON ──
    {
        id: 'hl_1',
        text: "The philosophical implications of artificial general intelligence extend profoundly into existential metaphysics, cognitive ethics, and the ontological definition of conscious experience. As generative neural architectures achieve superhuman benchmarks in semantic synthesis, symbolic mathematical deduction, and automated code generation, the demarcation between computational mimicry and genuine understanding becomes increasingly subtle. John Searle's seminal Chinese Room thought experiment established that syntactic manipulation of symbolic tokens does not inherently substantiate semantic comprehension. Contemporary researchers in neurophilosophy argue that authentic consciousness necessitates embodied sensory grounding, active biological homeostasis, and subjective qualia. As sovereign nation-states and multinational technological conglomerates deploy autonomous decision engines across judicial sentencing, algorithmic high-frequency trading, and automated surgical diagnostics, the urgency for explainable artificial intelligence frameworks, algorithmic bias mitigation, and robust ethical alignment mechanisms has become paramount for safeguarding civilization's collective trajectory.",
        difficulty: 'hard',
        category: 'tech',
    },
    {
        id: 'hl_2',
        text: "Quantum electrodynamics and general relativity represent the two foundational pillars of twentieth-century theoretical physics, yet reconciling their incompatible geometric and probabilistic formalisms remains the preeminent frontier in quantum gravity. General relativity conceptualizes gravitation not as a conventional Newtonian force, but as the intrinsic curvature of four-dimensional Riemannian spacetime caused by the uneven distribution of mass-energy tensors. In stark contrast, quantum field theory models fundamental subatomic interactions through non-commutative operator fields and gauge boson exchanges within quantized probability amplitudes. String theory and loop quantum gravity offer mathematically rigorous frameworks seeking to resolve spacetime singularities, explain black hole thermodynamics, and unify the electroweak, strong nuclear, and gravitational forces into a coherent, comprehensive theory of everything.",
        difficulty: 'hard',
        category: 'science',
    },

    // ── PRO CODE & DRILLS ──
    {
        id: 'pro_1',
        text: "const asyncFetchLeaderboard = async (eventId = 'EVT-2026', limit = 50): Promise<Array<{ rank: number; wpm: number; accuracy: number; }>> => { const res = await fetch(`https://api.ztypers.com/v2/events/${eventId}/live?limit=${limit}`, { headers: { 'Authorization': 'Bearer 0x9A7B3C1', 'Content-Type': 'application/json' } }); if (!res.ok) throw new Error(`HTTP_${res.status}: Request failed!`); return await res.json(); };",
        difficulty: 'hard',
        category: 'drills',
    },
    {
        id: 'pro_2',
        text: "Speed drill test (symbols & numbers): Total Assets: ₹1,50,000.00; Net Margin = +28.75%; Equation: f(x, y) = (x^2 + y^2) / sqrt(2*PI); Coordinates: [28.6139° N, 77.2090° E]; Password Token: #Z-Typers@2026! Speed + Accuracy = Championship Victory.",
        difficulty: 'hard',
        category: 'drills',
    },
];

// ════════════════════ BACKWARD COMPATIBLE ARRAYS ════════════════════
export const easyParagraphs = PARAGRAPH_LIBRARY.filter(p => p.difficulty === 'easy').map(p => p.text);
export const mediumParagraphs = PARAGRAPH_LIBRARY.filter(p => p.difficulty === 'medium').map(p => p.text);
export const hardParagraphs = PARAGRAPH_LIBRARY.filter(p => p.difficulty === 'hard').map(p => p.text);
export const paragraphs = PARAGRAPH_LIBRARY.map(p => p.text);

// ════════════════════ ADVANCED SHUFFLE & RANDOMIZER ENGINE ════════════════════
/**
 * Intelligently retrieves a fresh, non-repeating paragraph based on criteria.
 * @param {Object} options
 * @param {string} [options.difficulty='medium'] - 'easy' | 'medium' | 'hard' | 'all'
 * @param {string} [options.length='any'] - 'short' | 'medium' | 'long' | 'marathon' | 'any'
 * @param {string} [options.category='all'] - 'tech' | 'motivation' | 'science' | 'stories' | 'business' | 'drills' | 'all'
 * @param {string} [options.excludeText=''] - The currently displayed text to ensure a fresh, changed output
 * @returns {string} Shuffled paragraph text
 */
export const getShuffledParagraph = ({
    difficulty = 'medium',
    length = 'any',
    category = 'all',
    excludeText = '',
} = {}) => {
    let pool = PARAGRAPH_LIBRARY;

    // Filter by difficulty if not 'all'
    if (difficulty && difficulty !== 'all') {
        const diffLower = difficulty.toLowerCase();
        pool = pool.filter(p => p.difficulty === diffLower);
    }

    // Filter by category if not 'all'
    if (category && category !== 'all') {
        pool = pool.filter(p => p.category === category);
    }

    // Filter by length range if specified
    if (length && length !== 'any') {
        const lenConfig = PARAGRAPH_LENGTHS.find(l => l.id === length);
        if (lenConfig) {
            pool = pool.filter(p => {
                const words = countWords(p.text);
                return words >= lenConfig.minWords && words <= lenConfig.maxWords;
            });
        }
    }

    // If filter resulted in empty pool, relax category/length
    if (pool.length === 0) {
        if (difficulty && difficulty !== 'all') {
            pool = PARAGRAPH_LIBRARY.filter(p => p.difficulty === difficulty.toLowerCase());
        } else {
            pool = PARAGRAPH_LIBRARY;
        }
    }

    // Filter out the current text to guarantee a fresh change
    let candidatePool = pool.filter(p => p.text.trim() !== (excludeText || '').trim());
    if (candidatePool.length === 0) {
        candidatePool = pool;
    }

    const selected = candidatePool[Math.floor(Math.random() * candidatePool.length)];
    return selected?.text || "The quick brown fox jumps over the lazy dog. Type with rhythm, focus on accuracy, and watch your speed rise.";
};

// Legacy fallback helper
export const getRandomParagraph = (difficulty = 'medium') => {
    return getShuffledParagraph({ difficulty });
};
