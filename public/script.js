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
            // Use relative URL for deployment readiness
            const response = await fetch('/api/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ prompt })
            });

            const data = await response.json();

            if (!response.ok) {
                showError(data.error || data.message || 'An error occurred during generation.');
            } else if (data.success === false) {
                showError(data.error || data.message || 'Generation failed.');
            } else {
                renderOutput(data);
            }
        } catch (error) {
            showError('Could not connect to backend. Make sure the server is running.');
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

        // 1. Pipeline Success Status
        if (data.success === true) {
            addStatusBadge('Pipeline executed successfully', 'status-success');
        } else {
            addStatusBadge('Pipeline failed', 'status-error');
        }

        // 2. Validation Status (Stage 4)
        if (data.stage4_validation) {
            if (data.stage4_validation.is_valid) {
                addStatusBadge('Validation: PASSED', 'status-success');
            } else {
                const issueCount = data.stage4_validation.issues?.length || 0;
                addStatusBadge(`Validation: ${issueCount} issues found`, 'status-error');
            }
        }

        // 3. Execution Readiness Status (Stage 6)
        if (data.stage6_execution_check) {
            if (data.stage6_execution_check.is_ready) {
                addStatusBadge('Execution: READY', 'status-success');
            } else {
                const failCount = data.stage6_execution_check.summary?.failed || 0;
                addStatusBadge(`Execution: ${failCount} critical failures`, 'status-error');
            }
            
            // Show warnings if any
            if (data.stage6_execution_check.summary?.warnings > 0) {
                addStatusBadge(`${data.stage6_execution_check.summary.warnings} Execution Warnings`, 'status-warning');
            }
        }
    }

    function addStatusBadge(text, className) {
        const badge = document.createElement('div');
        badge.className = `status-badge ${className}`;
        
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

        header.addEventListener('click', () => {
            card.classList.toggle('open');
        });

        return card;
    }
});
