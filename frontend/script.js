document.addEventListener('DOMContentLoaded', () => {
    const promptInput = document.getElementById('promptInput');
    const generateBtn = document.getElementById('generateBtn');
    const loadingMessage = document.getElementById('loadingMessage');
    const errorMessage = document.getElementById('errorMessage');
    const statusIndicators = document.getElementById('statusIndicators');
    const outputSection = document.getElementById('outputSection');

    const STAGES = [
        { key: 'stage1_intent', label: 'Stage 1: Intent Extraction' },
        { key: 'stage2_design', label: 'Stage 2: System Design' },
        { key: 'stage3_schema', label: 'Stage 3: Schema Generation' },
        { key: 'stage4_validation', label: 'Stage 4: Validation' },
        { key: 'stage5_repair', label: 'Stage 5: Repair' },
        { key: 'stage6_execution_check', label: 'Stage 6: Execution Check' }
    ];

    generateBtn.addEventListener('click', async () => {
        const prompt = promptInput.value.trim();

        // Reset UI
        errorMessage.classList.add('hidden');
        statusIndicators.classList.add('hidden');
        statusIndicators.innerHTML = '';
        outputSection.classList.add('hidden');
        outputSection.innerHTML = '';

        if (!prompt) {
            showError('Please enter an app idea');
            return;
        }

        // Show loading state
        setLoading(true);

        try {
            const response = await fetch('http://localhost:3000/api/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ prompt })
            });

            const data = await response.json();

            if (!response.ok) {
                // If backend returns an error status code
                showError(data.error || data.message || 'An error occurred during generation.');
            } else if (data.success === false) {
                // If backend returns success false
                showError(data.error || data.message || 'Generation failed.');
            } else {
                // Success
                renderOutput(data);
            }
        } catch (error) {
            showError('Could not connect to backend. Make sure server is running on port 3000.');
            console.error('Fetch error:', error);
        } finally {
            setLoading(false);
        }
    });

    function setLoading(isLoading) {
        if (isLoading) {
            loadingMessage.classList.remove('hidden');
            generateBtn.disabled = true;
            promptInput.disabled = true;
        } else {
            loadingMessage.classList.add('hidden');
            generateBtn.disabled = false;
            promptInput.disabled = false;
        }
    }

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.classList.remove('hidden');
    }

    function renderOutput(data) {
        renderStatusIndicators(data);
        renderStages(data);
    }

    function renderStatusIndicators(data) {
        statusIndicators.innerHTML = '';
        statusIndicators.classList.remove('hidden');

        // Check global success
        if (data.success === true) {
            addStatusBadge('Pipeline executed successfully', 'status-success');
        }

        // Check validation
        if (data.stage4_validation && data.stage4_validation.is_valid === false) {
            addStatusBadge('Validation issues found', 'status-error');
        }

        // Check execution ready
        if (data.stage6_execution_check && data.stage6_execution_check.is_ready === false) {
            addStatusBadge('Execution check not ready', 'status-warning');
        }
    }

    function addStatusBadge(text, className) {
        const badge = document.createElement('div');
        badge.className = `status-badge ${className}`;
        
        // Add a simple dot icon
        const dot = document.createElement('span');
        dot.style.display = 'inline-block';
        dot.style.width = '8px';
        dot.style.height = '8px';
        dot.style.borderRadius = '50%';
        dot.style.backgroundColor = 'currentColor';
        
        badge.appendChild(dot);
        badge.appendChild(document.createTextNode(text));
        
        statusIndicators.appendChild(badge);
    }

    function renderStages(data) {
        outputSection.innerHTML = '';
        outputSection.classList.remove('hidden');

        STAGES.forEach(stage => {
            if (data[stage.key]) {
                const card = createStageCard(stage.label, data[stage.key]);
                outputSection.appendChild(card);
            }
        });
    }

    function createStageCard(title, content) {
        const card = document.createElement('div');
        card.className = 'stage-card';

        const header = document.createElement('div');
        header.className = 'stage-header';
        header.textContent = title;

        const contentContainer = document.createElement('div');
        contentContainer.className = 'stage-content';

        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = JSON.stringify(content, null, 2);
        
        pre.appendChild(code);
        contentContainer.appendChild(pre);

        card.appendChild(header);
        card.appendChild(contentContainer);

        // Toggle functionality
        header.addEventListener('click', () => {
            card.classList.toggle('open');
        });

        return card;
    }
});
