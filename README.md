# ThinkBoard — Your Thoughts → Live AI Graph

A beautiful, glassy dark thought visualization tool that converts your plain text thoughts into an interactive graph of nodes and connections using local AI (Ollama).

## Features

- 🧠 **Automatic Concept Extraction**: Type thoughts and watch them become nodes
- 🔗 **Relationship Detection**: AI identifies connections between ideas
- 🎨 **Glassy Dark Design**: Beautiful Apple-inspired UI
- 📊 **Live Graph Visualization**: Interactive, draggable nodes
- 🎯 **Theme Detection**: Automatically identifies themes across your thoughts
- 📝 **AI Summaries**: Generate summaries of your thought graph
- 🚀 **Local AI**: Uses Ollama for privacy and speed

## Setup

1. **Install Ollama**: Download from [ollama.ai](https://ollama.ai)

2. **Pull a model** (if you haven't already):
   ```bash
   ollama pull llama3.2
   ```
   Or use any other model you prefer (update `this.model` in `app.js`)

3. **Start Ollama**:
   ```bash
   ollama serve
   ```

4. **Open the app**: Simply open `index.html` in your browser

## Usage

1. Type your thoughts in the input field
2. Click "Process Thought" or press `Ctrl+Enter`
3. Watch as concepts become nodes and relationships become connections
4. Drag nodes around to reorganize your graph
5. Use "Detect Themes" to find patterns
6. Use "Generate Summary" for an AI summary of all your thoughts

## Customization

- Change the Ollama model in `app.js` (line 8): `this.model = 'your-model-name'`
- Adjust colors in `styles.css` using CSS variables
- Modify the Ollama URL if running on a different port

## Requirements

- Modern web browser (Chrome, Firefox, Safari, Edge)
- Ollama running on `localhost:11434`
- An Ollama model installed (e.g., llama3.2, mistral, etc.)

## Design

The app features a glassmorphism design with:
- Dark, minimal aesthetic
- Glassy, blurred panels
- Smooth animations
- Apple-inspired typography
- Responsive layout

Enjoy thinking visually! 🧠✨

