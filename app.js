class ThinkBoard {
    constructor() {
        this.nodes = [];
        this.connections = [];
        this.shapes = [];
        this.freehandPaths = [];
        this.texts = [];
        this.canvas = document.getElementById('graphCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.selectedNode = null;
        this.selectedShape = null;
        this.isDragging = false;
        this.isDrawing = false;
        this.dragOffset = { x: 0, y: 0 };
        this.ollamaUrl = 'http://localhost:11434/api/generate';
        this.model = 'llama3.2';
        this.mode = 'select';
        this.connectionStart = null;
        this.defaultNodeColor = '#6496ff';
        this.defaultConnectionColor = '#6496ff';
        this.defaultBgColor = '#252525';
        this.currentColor = '#6496ff';
        this.showArrows = true;
        this.nodeColorMap = new Map();
        this.connectionColorMap = new Map();
        this.drawingStart = { x: 0, y: 0 };
        this.currentPath = [];
        this.currentText = null;
        
        this.setupCanvas();
        this.setupEventListeners();
        this.animate();
    }

    setupCanvas() {
        const container = this.canvas.parentElement;
        const resizeCanvas = () => {
            this.canvas.width = container.clientWidth;
            this.canvas.height = container.clientHeight;
            this.draw();
        };
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
    }

    setupEventListeners() {
        document.getElementById('processBtn').addEventListener('click', () => this.processThought());
        document.getElementById('clearBtn').addEventListener('click', () => this.clearGraph());
        document.getElementById('summaryBtn').addEventListener('click', () => this.generateSummary());
        document.getElementById('themesBtn').addEventListener('click', () => this.detectThemes());
        document.getElementById('selectBtn').addEventListener('click', () => this.setMode('select'));
        document.getElementById('freehandBtn').addEventListener('click', () => this.setMode('freehand'));
        document.getElementById('boxBtn').addEventListener('click', () => this.setMode('box'));
        document.getElementById('lineBtn').addEventListener('click', () => this.setMode('line'));
        document.getElementById('arrowBtn').addEventListener('click', () => this.setMode('arrow'));
        document.getElementById('textBtn').addEventListener('click', () => this.setMode('text'));
        document.getElementById('eraserBtn').addEventListener('click', () => this.setMode('eraser'));
        document.getElementById('addNodeBtn').addEventListener('click', () => this.setMode('addNode'));
        document.getElementById('addConnectionBtn').addEventListener('click', () => this.setMode('addConnection'));
        document.getElementById('editColorBtn').addEventListener('click', () => this.toggleColorPanel());
        document.getElementById('exportPngBtn').addEventListener('click', () => this.exportImage('png'));
        document.getElementById('exportJpgBtn').addEventListener('click', () => this.exportImage('jpg'));
        document.getElementById('nodeColorPicker').addEventListener('change', (e) => this.updateNodeColor(e.target.value));
        document.getElementById('connectionColorPicker').addEventListener('change', (e) => this.updateConnectionColor(e.target.value));
        document.getElementById('bgColorPicker').addEventListener('change', (e) => this.updateBgColor(e.target.value));
        document.getElementById('saveNodeBtn').addEventListener('click', () => this.saveNodeEdit());
        document.getElementById('deleteNodeBtn').addEventListener('click', () => this.deleteSelectedNode());
        
        document.getElementById('thoughtInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
                this.processThought();
            }
        });

        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', () => this.handleMouseUp());
        this.canvas.addEventListener('mouseleave', () => this.handleMouseUp());
        this.canvas.addEventListener('dblclick', (e) => this.handleDoubleClick(e));
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.handleRightClick(e);
        });
    }

    setMode(mode) {
        this.mode = mode;
        document.querySelectorAll('.control-btn').forEach(btn => btn.classList.remove('active'));
        const modeMap = {
            'select': 'selectBtn',
            'freehand': 'freehandBtn',
            'box': 'boxBtn',
            'line': 'lineBtn',
            'arrow': 'arrowBtn',
            'text': 'textBtn',
            'eraser': 'eraserBtn',
            'addNode': 'addNodeBtn',
            'addConnection': 'addConnectionBtn'
        };
        if (modeMap[mode]) {
            document.getElementById(modeMap[mode]).classList.add('active');
        }
        const modeText = {
            'select': 'Mode: Select',
            'freehand': 'Mode: Freehand (Drag to draw)',
            'box': 'Mode: Box (Drag to draw)',
            'line': 'Mode: Line (Drag to draw)',
            'arrow': 'Mode: Arrow (Drag to draw)',
            'text': 'Mode: Text (Click to add)',
            'eraser': 'Mode: Eraser (Click to delete)',
            'addNode': 'Mode: Add Node',
            'addConnection': 'Mode: Add Connection'
        };
        document.getElementById('modeIndicator').textContent = modeText[mode] || 'Mode: Select';
        this.connectionStart = null;
        this.canvas.style.cursor = mode === 'eraser' ? 'crosshair' : mode === 'text' ? 'text' : 'default';
    }

    toggleColorPanel() {
        const panel = document.getElementById('colorPanel');
        panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    }

    updateNodeColor(color) {
        this.currentColor = color;
        if (this.selectedNode) {
            this.nodeColorMap.set(this.selectedNode.id, color);
        } else {
            this.defaultNodeColor = color;
        }
    }

    updateConnectionColor(color) {
        this.currentColor = color;
        this.defaultConnectionColor = color;
    }

    updateBgColor(color) {
        this.defaultBgColor = color;
        this.canvas.parentElement.style.backgroundColor = color;
    }

    async processThought() {
        const input = document.getElementById('thoughtInput');
        const text = input.value.trim();
        if (!text) return;

        const btn = document.getElementById('processBtn');
        btn.disabled = true;
        btn.querySelector('span').textContent = 'Processing...';

        try {
            const extracted = await this.extractConcepts(text);
            this.addNodesFromText(extracted.concepts, text);
            this.addConnections(extracted.relationships);
            input.value = '';
            this.updateStats();
            if (this.nodes.length >= 3) {
                this.detectThemes();
            }
        } catch (error) {
            console.error('Error processing thought:', error);
            alert('Error processing thought. Make sure Ollama is running on localhost:11434');
        } finally {
            btn.disabled = false;
            btn.querySelector('span').textContent = 'Process Thought';
        }
    }

    async extractConcepts(text) {
        const prompt = `Analyze the following text and extract:
1. Key concepts/ideas (as a JSON array of strings)
2. Relationships between concepts (as a JSON array of objects with "from", "to", "type" fields)

Text: "${text}"

Respond ONLY with valid JSON in this format:
{
  "concepts": ["concept1", "concept2", ...],
  "relationships": [{"from": "concept1", "to": "concept2", "type": "relates to"}, ...]
}`;

        try {
            const response = await fetch(this.ollamaUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.model,
                    prompt: prompt,
                    stream: false,
                    options: {
                        temperature: 0.7,
                        top_p: 0.9
                    }
                })
            });

            const data = await response.json();
            const responseText = data.response || '';
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }
            return this.simpleExtraction(text);
        } catch (error) {
            console.error('Ollama error:', error);
            return this.simpleExtraction(text);
        }
    }

    simpleExtraction(text) {
        const words = text.toLowerCase().match(/\b\w{4,}\b/g) || [];
        const concepts = [...new Set(words)].slice(0, 5);
        const relationships = [];
        for (let i = 0; i < concepts.length - 1; i++) {
            relationships.push({
                from: concepts[i],
                to: concepts[i + 1],
                type: 'relates to'
            });
        }
        return { concepts, relationships };
    }

    addNodesFromText(concepts, sourceText) {
        concepts.forEach(concept => {
            const existing = this.nodes.find(n => n.label.toLowerCase() === concept.toLowerCase());
            if (!existing) {
                const node = {
                    id: this.nodes.length > 0 ? Math.max(...this.nodes.map(n => n.id)) + 1 : 0,
                    label: concept,
                    x: Math.random() * (this.canvas.width - 200) + 100,
                    y: Math.random() * (this.canvas.height - 200) + 100,
                    radius: 30 + Math.random() * 20,
                    sourceText: sourceText
                };
                this.nodes.push(node);
            }
        });
    }

    addConnections(relationships) {
        relationships.forEach(rel => {
            const fromNode = this.nodes.find(n => n.label.toLowerCase() === rel.from.toLowerCase());
            const toNode = this.nodes.find(n => n.label.toLowerCase() === rel.to.toLowerCase());
            if (fromNode && toNode) {
                const existing = this.connections.find(c => 
                    (c.from === fromNode.id && c.to === toNode.id) ||
                    (c.from === toNode.id && c.to === fromNode.id)
                );
                if (!existing) {
                    this.connections.push({
                        id: this.connections.length,
                        from: fromNode.id,
                        to: toNode.id,
                        type: rel.type || 'relates to'
                    });
                }
            }
        });
    }

    async generateSummary() {
        if (this.nodes.length === 0) {
            document.getElementById('summaryContent').textContent = 'No thoughts to summarize yet.';
            return;
        }

        const allText = this.nodes.map(n => n.sourceText).join(' ');
        const prompt = `Summarize the following collection of thoughts in 2-3 sentences:

${allText}

Provide a concise summary:`;

        try {
            const response = await fetch(this.ollamaUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.model,
                    prompt: prompt,
                    stream: false
                })
            });

            const data = await response.json();
            document.getElementById('summaryContent').textContent = data.response || 'Unable to generate summary.';
        } catch (error) {
            document.getElementById('summaryContent').textContent = 'Error generating summary. Make sure Ollama is running.';
        }
    }

    async detectThemes() {
        if (this.nodes.length === 0) {
            document.getElementById('themesContent').textContent = 'No thoughts to analyze yet.';
            return;
        }

        const concepts = this.nodes.map(n => n.label).join(', ');
        const prompt = `Identify 3-5 main themes from these concepts: ${concepts}

Respond with a JSON array of theme names: ["theme1", "theme2", ...]`;

        try {
            const response = await fetch(this.ollamaUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.model,
                    prompt: prompt,
                    stream: false
                })
            });

            const data = await response.json();
            const responseText = data.response || '';
            const jsonMatch = responseText.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
                const themes = JSON.parse(jsonMatch[0]);
                const themesHtml = themes.map(theme => 
                    `<span class="theme-tag">${theme}</span>`
                ).join('');
                document.getElementById('themesContent').innerHTML = themesHtml;
            } else {
                document.getElementById('themesContent').textContent = 'Unable to detect themes.';
            }
        } catch (error) {
            document.getElementById('themesContent').textContent = 'Error detecting themes. Make sure Ollama is running.';
        }
    }

    clearGraph() {
        if (confirm('Clear everything?')) {
            this.nodes = [];
            this.connections = [];
            this.shapes = [];
            this.freehandPaths = [];
            this.texts = [];
            this.selectedNode = null;
            this.selectedShape = null;
            this.nodeColorMap.clear();
            this.connectionColorMap.clear();
            this.updateStats();
            document.getElementById('summaryContent').textContent = 'Your thought graph summary will appear here...';
            document.getElementById('themesContent').textContent = 'Detected themes will appear here...';
            document.getElementById('nodeEditor').style.display = 'none';
        }
    }

    updateStats() {
        document.getElementById('nodeCount').textContent = this.nodes.length;
        document.getElementById('connectionCount').textContent = this.connections.length;
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.freehandPaths.forEach(path => {
            this.drawFreehandPath(path);
        });
        
        this.shapes.forEach(shape => {
            if (shape.type === 'box') {
                this.drawBox(shape);
            } else if (shape.type === 'line') {
                this.drawLine(shape);
            } else if (shape.type === 'arrow') {
                this.drawArrow(shape);
            }
        });
        
        this.connections.forEach(conn => {
            const fromNode = this.nodes.find(n => n.id === conn.from);
            const toNode = this.nodes.find(n => n.id === conn.to);
            if (fromNode && toNode) {
                this.drawConnection(fromNode, toNode, conn);
            }
        });
        
        this.texts.forEach(text => {
            this.drawText(text);
        });
        
        this.nodes.forEach(node => {
            this.drawNode(node);
        });
        
        if (this.isDrawing && this.mode === 'box') {
            const rect = this.canvas.getBoundingClientRect();
            const currentX = this.lastMouseX - rect.left;
            const currentY = this.lastMouseY - rect.top;
            this.ctx.strokeStyle = this.currentColor;
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(
                this.drawingStart.x,
                this.drawingStart.y,
                currentX - this.drawingStart.x,
                currentY - this.drawingStart.y
            );
        } else if (this.isDrawing && (this.mode === 'line' || this.mode === 'arrow')) {
            const rect = this.canvas.getBoundingClientRect();
            const currentX = this.lastMouseX - rect.left;
            const currentY = this.lastMouseY - rect.top;
            this.ctx.strokeStyle = this.currentColor;
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(this.drawingStart.x, this.drawingStart.y);
            this.ctx.lineTo(currentX, currentY);
            this.ctx.stroke();
            if (this.mode === 'arrow') {
                this.drawArrowHead(this.drawingStart.x, this.drawingStart.y, currentX, currentY);
            }
        } else if (this.isDrawing && this.mode === 'freehand' && this.currentPath.length > 0) {
            this.ctx.strokeStyle = this.currentColor;
            this.ctx.lineWidth = 2;
            this.ctx.lineCap = 'round';
            this.ctx.lineJoin = 'round';
            this.ctx.beginPath();
            this.ctx.moveTo(this.currentPath[0].x, this.currentPath[0].y);
            for (let i = 1; i < this.currentPath.length; i++) {
                this.ctx.lineTo(this.currentPath[i].x, this.currentPath[i].y);
            }
            this.ctx.stroke();
        }
    }

    drawFreehandPath(path) {
        if (path.points.length < 2) return;
        this.ctx.strokeStyle = path.color;
        this.ctx.lineWidth = 2;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.beginPath();
        this.ctx.moveTo(path.points[0].x, path.points[0].y);
        for (let i = 1; i < path.points.length; i++) {
            this.ctx.lineTo(path.points[i].x, path.points[i].y);
        }
        this.ctx.stroke();
    }

    drawBox(shape) {
        this.ctx.strokeStyle = shape.color;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
    }

    drawLine(shape) {
        this.ctx.strokeStyle = shape.color;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(shape.x1, shape.y1);
        this.ctx.lineTo(shape.x2, shape.y2);
        this.ctx.stroke();
    }

    drawArrow(shape) {
        this.ctx.strokeStyle = shape.color;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(shape.x1, shape.y1);
        this.ctx.lineTo(shape.x2, shape.y2);
        this.ctx.stroke();
        this.drawArrowHead(shape.x1, shape.y1, shape.x2, shape.y2, shape.color);
    }

    drawArrowHead(x1, y1, x2, y2, color = this.currentColor) {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const arrowLength = 10;
        const arrowAngle = Math.PI / 6;
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.moveTo(x2, y2);
        this.ctx.lineTo(
            x2 - arrowLength * Math.cos(angle - arrowAngle),
            y2 - arrowLength * Math.sin(angle - arrowAngle)
        );
        this.ctx.lineTo(
            x2 - arrowLength * Math.cos(angle + arrowAngle),
            y2 - arrowLength * Math.sin(angle + arrowAngle)
        );
        this.ctx.closePath();
        this.ctx.fill();
    }

    drawText(text) {
        this.ctx.fillStyle = text.color;
        this.ctx.font = '14px -apple-system, BlinkMacSystemFont, sans-serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        this.ctx.fillText(text.content, text.x, text.y);
    }

    drawConnection(from, to, conn) {
        const color = this.connectionColorMap.get(conn.id) || this.defaultConnectionColor;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const angle = Math.atan2(dy, dx);
        
        const startX = from.x + (from.radius * Math.cos(angle));
        const startY = from.y + (from.radius * Math.sin(angle));
        const endX = to.x - (to.radius * Math.cos(angle));
        const endY = to.y - (to.radius * Math.sin(angle));
        
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(startX, startY);
        this.ctx.lineTo(endX, endY);
        this.ctx.stroke();
        
        if (this.showArrows) {
            this.drawArrowHead(startX, startY, endX, endY, color);
        }
    }

    drawNode(node) {
        const isSelected = this.selectedNode === node;
        const color = this.nodeColorMap.get(node.id) || this.defaultNodeColor;
        const rgb = this.hexToRgb(color);
        
        this.ctx.beginPath();
        this.ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        this.ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.4)`;
        this.ctx.fill();
        this.ctx.strokeStyle = isSelected ? '#ffffff' : color;
        this.ctx.lineWidth = isSelected ? 3 : 2;
        this.ctx.stroke();
        
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = '12px -apple-system, BlinkMacSystemFont, sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        
        const maxWidth = node.radius * 1.5;
        let label = node.label;
        if (this.ctx.measureText(label).width > maxWidth) {
            label = label.substring(0, 8) + '...';
        }
        
        this.ctx.fillText(label, node.x, node.y);
    }

    hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : { r: 100, g: 150, b: 255 };
    }

    getNodeAt(x, y) {
        return this.nodes.find(node => {
            const dx = x - node.x;
            const dy = y - node.y;
            return Math.sqrt(dx * dx + dy * dy) <= node.radius;
        });
    }

    getShapeAt(x, y) {
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i];
            if (shape.type === 'box') {
                if (x >= shape.x && x <= shape.x + shape.width &&
                    y >= shape.y && y <= shape.y + shape.height) {
                    return shape;
                }
            } else if (shape.type === 'line' || shape.type === 'arrow') {
                const dist = this.pointToLineDistance(x, y, shape.x1, shape.y1, shape.x2, shape.y2);
                if (dist < 5) {
                    return shape;
                }
            }
        }
        for (let i = this.freehandPaths.length - 1; i >= 0; i--) {
            const path = this.freehandPaths[i];
            for (let j = 0; j < path.points.length; j++) {
                const p = path.points[j];
                const dist = Math.sqrt((x - p.x) ** 2 + (y - p.y) ** 2);
                if (dist < 5) {
                    return path;
                }
            }
        }
        for (let i = this.texts.length - 1; i >= 0; i--) {
            const text = this.texts[i];
            const metrics = this.ctx.measureText(text.content);
            if (x >= text.x && x <= text.x + metrics.width &&
                y >= text.y && y <= text.y + 20) {
                return text;
            }
        }
        return null;
    }

    pointToLineDistance(px, py, x1, y1, x2, y2) {
        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        if (lenSq !== 0) param = dot / lenSq;
        let xx, yy;
        if (param < 0) {
            xx = x1;
            yy = y1;
        } else if (param > 1) {
            xx = x2;
            yy = y2;
        } else {
            xx = x1 + param * C;
            yy = y1 + param * D;
        }
        const dx = px - xx;
        const dy = py - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }

    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.mode === 'eraser') {
            const shape = this.getShapeAt(x, y);
            if (shape) {
                if (this.shapes.includes(shape)) {
                    this.shapes = this.shapes.filter(s => s !== shape);
                } else if (this.freehandPaths.includes(shape)) {
                    this.freehandPaths = this.freehandPaths.filter(p => p !== shape);
                } else if (this.texts.includes(shape)) {
                    this.texts = this.texts.filter(t => t !== shape);
                }
            }
            const node = this.getNodeAt(x, y);
            if (node) {
                this.nodes = this.nodes.filter(n => n.id !== node.id);
                this.connections = this.connections.filter(c => 
                    c.from !== node.id && c.to !== node.id
                );
            }
            return;
        }
        
        if (this.mode === 'text') {
            const text = prompt('Enter text:');
            if (text) {
                this.texts.push({
                    x: x,
                    y: y,
                    content: text,
                    color: this.currentColor
                });
            }
            return;
        }
        
        if (this.mode === 'freehand' || this.mode === 'box' || this.mode === 'line' || this.mode === 'arrow') {
            this.isDrawing = true;
            this.drawingStart = { x, y };
            this.currentPath = [{ x, y }];
            return;
        }
        
        const node = this.getNodeAt(x, y);
        
        if (this.mode === 'addNode') {
            const label = prompt('Enter node label:');
            if (label) {
                const newNode = {
                    id: this.nodes.length > 0 ? Math.max(...this.nodes.map(n => n.id)) + 1 : 0,
                    label: label,
                    x: x,
                    y: y,
                    radius: 35,
                    sourceText: ''
                };
                this.nodes.push(newNode);
                this.updateStats();
            }
            this.setMode('select');
        } else if (this.mode === 'addConnection') {
            if (node) {
                if (!this.connectionStart) {
                    this.connectionStart = node;
                } else if (this.connectionStart !== node) {
                    const existing = this.connections.find(c => 
                        (c.from === this.connectionStart.id && c.to === node.id) ||
                        (c.from === node.id && c.to === this.connectionStart.id)
                    );
                    if (!existing) {
                        this.connections.push({
                            id: this.connections.length,
                            from: this.connectionStart.id,
                            to: node.id,
                            type: 'relates to'
                        });
                        this.updateStats();
                    }
                    this.connectionStart = null;
                    this.setMode('select');
                }
            }
        } else {
            if (node) {
                this.selectedNode = node;
                this.isDragging = true;
                this.dragOffset = { x: x - node.x, y: y - node.y };
                this.showNodeEditor(node);
            } else {
                this.selectedNode = null;
                document.getElementById('nodeEditor').style.display = 'none';
            }
        }
    }

    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        
        if (this.isDrawing && this.mode === 'freehand') {
            this.currentPath.push({ x, y });
        }
        
        if (this.isDragging && this.selectedNode) {
            this.selectedNode.x = x - this.dragOffset.x;
            this.selectedNode.y = y - this.dragOffset.y;
            this.selectedNode.x = Math.max(this.selectedNode.radius, 
                Math.min(this.canvas.width - this.selectedNode.radius, this.selectedNode.x));
            this.selectedNode.y = Math.max(this.selectedNode.radius, 
                Math.min(this.canvas.height - this.selectedNode.radius, this.selectedNode.y));
        } else if (this.mode === 'select') {
            const node = this.getNodeAt(x, y);
            const tooltip = document.getElementById('nodeTooltip');
            if (node) {
                tooltip.textContent = node.label;
                tooltip.style.left = e.clientX + 'px';
                tooltip.style.top = (e.clientY - 30) + 'px';
                tooltip.classList.add('visible');
            } else {
                tooltip.classList.remove('visible');
            }
        }
    }

    handleMouseUp() {
        if (this.isDrawing) {
            if (this.mode === 'freehand' && this.currentPath.length > 1) {
                this.freehandPaths.push({
                    points: [...this.currentPath],
                    color: this.currentColor
                });
            } else if (this.mode === 'box') {
                const rect = this.canvas.getBoundingClientRect();
                const endX = this.lastMouseX - rect.left;
                const endY = this.lastMouseY - rect.top;
                const width = endX - this.drawingStart.x;
                const height = endY - this.drawingStart.y;
                if (Math.abs(width) > 5 && Math.abs(height) > 5) {
                    this.shapes.push({
                        type: 'box',
                        x: Math.min(this.drawingStart.x, endX),
                        y: Math.min(this.drawingStart.y, endY),
                        width: Math.abs(width),
                        height: Math.abs(height),
                        color: this.currentColor
                    });
                }
            } else if (this.mode === 'line') {
                const rect = this.canvas.getBoundingClientRect();
                const endX = this.lastMouseX - rect.left;
                const endY = this.lastMouseY - rect.top;
                const dist = Math.sqrt((endX - this.drawingStart.x) ** 2 + (endY - this.drawingStart.y) ** 2);
                if (dist > 5) {
                    this.shapes.push({
                        type: 'line',
                        x1: this.drawingStart.x,
                        y1: this.drawingStart.y,
                        x2: endX,
                        y2: endY,
                        color: this.currentColor
                    });
                }
            } else if (this.mode === 'arrow') {
                const rect = this.canvas.getBoundingClientRect();
                const endX = this.lastMouseX - rect.left;
                const endY = this.lastMouseY - rect.top;
                const dist = Math.sqrt((endX - this.drawingStart.x) ** 2 + (endY - this.drawingStart.y) ** 2);
                if (dist > 5) {
                    this.shapes.push({
                        type: 'arrow',
                        x1: this.drawingStart.x,
                        y1: this.drawingStart.y,
                        x2: endX,
                        y2: endY,
                        color: this.currentColor
                    });
                }
            }
            this.isDrawing = false;
            this.currentPath = [];
        }
        this.isDragging = false;
    }

    handleDoubleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const node = this.getNodeAt(x, y);
        if (node) {
            const newLabel = prompt('Edit node label:', node.label);
            if (newLabel) {
                node.label = newLabel;
            }
        }
    }

    handleRightClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const node = this.getNodeAt(x, y);
        if (node && confirm('Delete this node?')) {
            this.nodes = this.nodes.filter(n => n.id !== node.id);
            this.connections = this.connections.filter(c => 
                c.from !== node.id && c.to !== node.id
            );
            if (this.selectedNode === node) {
                this.selectedNode = null;
                document.getElementById('nodeEditor').style.display = 'none';
            }
            this.updateStats();
        }
    }

    showNodeEditor(node) {
        const editor = document.getElementById('nodeEditor');
        document.getElementById('nodeLabelInput').value = node.label;
        editor.style.display = 'block';
    }

    saveNodeEdit() {
        if (this.selectedNode) {
            const input = document.getElementById('nodeLabelInput');
            this.selectedNode.label = input.value || this.selectedNode.label;
        }
    }

    deleteSelectedNode() {
        if (this.selectedNode && confirm('Delete this node?')) {
            const nodeId = this.selectedNode.id;
            this.nodes = this.nodes.filter(n => n.id !== nodeId);
            this.connections = this.connections.filter(c => 
                c.from !== nodeId && c.to !== nodeId
            );
            this.selectedNode = null;
            document.getElementById('nodeEditor').style.display = 'none';
            this.updateStats();
        }
    }

    exportImage(format) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = this.canvas.width;
        tempCanvas.height = this.canvas.height;
        const tempCtx = tempCanvas.getContext('2d');
        
        tempCtx.fillStyle = this.defaultBgColor;
        tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        
        this.freehandPaths.forEach(path => {
            if (path.points.length < 2) return;
            tempCtx.strokeStyle = path.color;
            tempCtx.lineWidth = 2;
            tempCtx.lineCap = 'round';
            tempCtx.lineJoin = 'round';
            tempCtx.beginPath();
            tempCtx.moveTo(path.points[0].x, path.points[0].y);
            for (let i = 1; i < path.points.length; i++) {
                tempCtx.lineTo(path.points[i].x, path.points[i].y);
            }
            tempCtx.stroke();
        });
        
        this.shapes.forEach(shape => {
            if (shape.type === 'box') {
                tempCtx.strokeStyle = shape.color;
                tempCtx.lineWidth = 2;
                tempCtx.strokeRect(shape.x, shape.y, shape.width, shape.height);
            } else if (shape.type === 'line') {
                tempCtx.strokeStyle = shape.color;
                tempCtx.lineWidth = 2;
                tempCtx.beginPath();
                tempCtx.moveTo(shape.x1, shape.y1);
                tempCtx.lineTo(shape.x2, shape.y2);
                tempCtx.stroke();
            } else if (shape.type === 'arrow') {
                tempCtx.strokeStyle = shape.color;
                tempCtx.lineWidth = 2;
                tempCtx.beginPath();
                tempCtx.moveTo(shape.x1, shape.y1);
                tempCtx.lineTo(shape.x2, shape.y2);
                tempCtx.stroke();
                const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
                const arrowLength = 10;
                const arrowAngle = Math.PI / 6;
                tempCtx.fillStyle = shape.color;
                tempCtx.beginPath();
                tempCtx.moveTo(shape.x2, shape.y2);
                tempCtx.lineTo(
                    shape.x2 - arrowLength * Math.cos(angle - arrowAngle),
                    shape.y2 - arrowLength * Math.sin(angle - arrowAngle)
                );
                tempCtx.lineTo(
                    shape.x2 - arrowLength * Math.cos(angle + arrowAngle),
                    shape.y2 - arrowLength * Math.sin(angle + arrowAngle)
                );
                tempCtx.closePath();
                tempCtx.fill();
            }
        });
        
        this.connections.forEach(conn => {
            const fromNode = this.nodes.find(n => n.id === conn.from);
            const toNode = this.nodes.find(n => n.id === conn.to);
            if (fromNode && toNode) {
                const color = this.connectionColorMap.get(conn.id) || this.defaultConnectionColor;
                const dx = toNode.x - fromNode.x;
                const dy = toNode.y - fromNode.y;
                const angle = Math.atan2(dy, dx);
                const startX = fromNode.x + (fromNode.radius * Math.cos(angle));
                const startY = fromNode.y + (fromNode.radius * Math.sin(angle));
                const endX = toNode.x - (toNode.radius * Math.cos(angle));
                const endY = toNode.y - (toNode.radius * Math.sin(angle));
                tempCtx.strokeStyle = color;
                tempCtx.lineWidth = 2;
                tempCtx.beginPath();
                tempCtx.moveTo(startX, startY);
                tempCtx.lineTo(endX, endY);
                tempCtx.stroke();
                if (this.showArrows) {
                    const arrowLength = 10;
                    const arrowAngle = Math.PI / 6;
                    tempCtx.fillStyle = color;
                    tempCtx.beginPath();
                    tempCtx.moveTo(endX, endY);
                    tempCtx.lineTo(
                        endX - arrowLength * Math.cos(angle - arrowAngle),
                        endY - arrowLength * Math.sin(angle - arrowAngle)
                    );
                    tempCtx.lineTo(
                        endX - arrowLength * Math.cos(angle + arrowAngle),
                        endY - arrowLength * Math.sin(angle + arrowAngle)
                    );
                    tempCtx.closePath();
                    tempCtx.fill();
                }
            }
        });
        
        this.texts.forEach(text => {
            tempCtx.fillStyle = text.color;
            tempCtx.font = '14px -apple-system, BlinkMacSystemFont, sans-serif';
            tempCtx.textAlign = 'left';
            tempCtx.textBaseline = 'top';
            tempCtx.fillText(text.content, text.x, text.y);
        });
        
        this.nodes.forEach(node => {
            const color = this.nodeColorMap.get(node.id) || this.defaultNodeColor;
            const rgb = this.hexToRgb(color);
            tempCtx.beginPath();
            tempCtx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            tempCtx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.4)`;
            tempCtx.fill();
            tempCtx.strokeStyle = color;
            tempCtx.lineWidth = 2;
            tempCtx.stroke();
            tempCtx.fillStyle = '#ffffff';
            tempCtx.font = '12px -apple-system, BlinkMacSystemFont, sans-serif';
            tempCtx.textAlign = 'center';
            tempCtx.textBaseline = 'middle';
            const maxWidth = node.radius * 1.5;
            let label = node.label;
            if (tempCtx.measureText(label).width > maxWidth) {
                label = label.substring(0, 8) + '...';
            }
            tempCtx.fillText(label, node.x, node.y);
        });
        
        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const quality = format === 'png' ? undefined : 0.95;
        tempCanvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `thinkboard.${format}`;
            a.click();
            URL.revokeObjectURL(url);
        }, mimeType, quality);
    }

    animate() {
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new ThinkBoard();
});
