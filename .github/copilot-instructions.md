# GitHub Copilot Instructions for Darbot Tuner

## Project Overview
Darbot Tuner is a comprehensive automotive diagnostic platform that extends OBD-II capabilities through Large Language Model (LLM) integration. It provides a unified interface for multiple vehicle diagnostic tools and supports real-time data monitoring, advanced diagnostics, and natural language analysis of vehicle data.

## Architecture & Key Components

### Core Architecture
- **Backend**: Python-based core with Flask web framework
- **Frontend**: Web application with retro cyber modern fluent design
- **Desktop**: WinUI 3 application targeting .NET 9
- **Integration**: MCP (Model Context Protocol) for LLM integration
- **Containerization**: Docker support with docker-compose

### Directory Structure
```
darbot_tuner/           # Main Python package
├── web_app/           # Flask web application
├── __init__.py        # Package initialization
└── [other core modules]

External Tools (integrated):
├── freediag/          # Vehicle diagnostic communication
├── AndrOBD/          # Android OBD diagnostics integration  
├── CarHackingTools/  # Vehicle security analysis tools
└── awesome-canbus/   # CAN bus documentation and resources

Configuration & Build:
├── .github/          # GitHub workflows and configurations
├── scripts/          # Build and utility scripts
├── tests/           # Test suites
├── setup.py         # Python package configuration
├── requirements.txt # Python dependencies
└── docker-compose.yml # Container orchestration
```

## Technology Stack

### Primary Technologies
- **Python 3.8+**: Main language with packages: `obd>=0.7.0`, `flask>=2.0.0`, `requests>=2.25.0`
- **Flask**: Web framework for the diagnostic interface
- **Docker**: Containerization and deployment
- **C#/.NET 9**: WinUI desktop application
- **PowerShell**: Windows installation and setup scripts
- **CMake**: Building freediag integration
- **Java**: AndrOBD integration

### Optional Dependencies
- **pybluez**: Bluetooth OBD-II adapter support (optional due to installation complexity)
- **pytest**: Testing framework (development dependency)

## Coding Standards & Style

### Follow the "Retro Cyber Modern Fluent" Style Guide
Reference: [STYLE_GUIDE.md](../STYLE_GUIDE.md)

**Documentation Style:**
- Write in active voice with short, direct sentences
- Keep paragraphs brief (≤3 sentences)
- Use Markdown headings, bullet lists, and code blocks
- Provide practical examples
- Avoid ambiguous phrasing; keep instructions actionable

**Visual Interface Style:**
- **Typography**: Inter (body), IBM Plex Mono (headings/labels)
- **Colors**: CSS variables with `--neon-` prefix for dark theme with glowing accents
- **Layout**: Generous spacing, dark background, clean and modern

### Python Code Standards
- Follow PEP 8 conventions
- Use descriptive variable and function names
- Include docstrings for classes and functions
- Handle exceptions gracefully with informative error messages
- Use logging instead of print statements (INFO level for normal operations)

## Development Patterns

### Common Patterns in Codebase

1. **Tool Integration Pattern**:
```python
def run_external_tool(tool_name, args):
    """Execute external diagnostic tool with error handling"""
    try:
        # Check if tool exists/is built
        # Execute with subprocess
        # Return formatted results
    except Exception as e:
        logger.error(f"Tool {tool_name} failed: {e}")
        return f"{tool_name} error: {str(e)}"
```

2. **Web App Route Pattern**:
```python
@app.route('/endpoint')
def endpoint_handler():
    """Handle web requests with consistent error responses"""
    try:
        # Process request
        return jsonify({"status": "success", "data": result})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})
```

3. **Installation Verification Pattern**:
```python
def verify_component():
    """Check if component is properly installed"""
    # Check file existence
    # Verify functionality
    # Return status and details
    return {"status": "PASS|FAIL|WARNING", "details": "..."}
```

## Installation & Build Process

### Installation Methods
1. **Core Only** (`--core-only`): Basic functionality, ~2 minutes
2. **Full Installation**: All external tools, ~15 minutes, requires Java/CMake
3. **Docker**: Containerized installation
4. **PyPI**: Package manager installation (when published)

### Build Requirements
- **Core**: Python 3.8+
- **Full**: Java, CMake, C++ compiler
- **Windows**: PowerShell execution policy bypass for scripts

### Testing
- Use `test_darbot.py` for basic functionality testing
- Use `verify_installation.py` for comprehensive installation verification
- External tools may have placeholder implementations when not built

## Key Configuration Files

### Package Configuration
- `setup.py`: Main package configuration with entry points `darbot-tuner` and `darbot-install`
- `requirements.txt`: Core Python dependencies
- `MANIFEST.in`: Package data inclusion rules

### Build & CI
- `.github/workflows/`: Automated builds for web app, validation, and releases
- `docker-compose.yml`: Container orchestration
- `scripts/build_web_app.py`: Web application build process

## Integration Guidelines

### External Tool Integration
- Each tool should have error handling for missing/unbuilt components
- Provide meaningful placeholder responses when tools aren't available
- Use consistent logging patterns
- Follow the established tool execution patterns

### Web Interface Development
- Follow the neon color scheme using CSS variables
- Maintain responsive design principles
- Use consistent navigation patterns
- Implement proper error handling and user feedback

### LLM Integration
- Follow MCP protocol standards
- Provide clear context about vehicle data
- Format responses for both human and machine consumption
- Handle edge cases gracefully

## Common Development Tasks

### Adding New Diagnostic Features
1. Implement in `darbot_tuner/` module
2. Add web interface route if needed
3. Update documentation
4. Add appropriate tests
5. Follow established error handling patterns

### Integrating New External Tools
1. Add to installation scripts (`install.py`, PowerShell scripts)
2. Implement tool wrapper with error handling
3. Add verification to test suites
4. Update documentation and README

### UI/UX Changes
1. Follow STYLE_GUIDE.md principles
2. Maintain dark theme with neon accents
3. Test across different screen sizes
4. Ensure accessibility standards

## Testing & Quality Assurance
- Run `test_darbot.py` for basic functionality
- Use `verify_installation.py` for full system verification
- Test both core-only and full installations
- Verify Docker containerization works
- Test cross-platform compatibility when possible

Remember: This is a diagnostic tool that interfaces with vehicles. Prioritize safety, reliability, and clear error reporting in all implementations.