# Darbot Tuner - Unified Container with All Dependencies
# This Dockerfile addresses the installation complexity by bundling all dependencies
FROM python:3.11-slim

# Set environment variables
ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
ENV PIP_TRUSTED_HOST=pypi.org
ENV PIP_TRUSTED_HOST=pypi.python.org
ENV PIP_TRUSTED_HOST=files.pythonhosted.org

# Install system dependencies for all tools
RUN apt-get update && apt-get install -y \
    # Build tools
    cmake \
    gcc \
    g++ \
    make \
    git \
    # Java for AndrOBD
    default-jdk \
    # Additional tools
    curl \
    wget \
    unzip \
    # Cleanup
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy the entire application
COPY . .

# Install Python dependencies with trusted hosts
RUN pip install --trusted-host pypi.org --trusted-host pypi.python.org --trusted-host files.pythonhosted.org --no-cache-dir -r requirements.txt

# Create necessary directories
RUN mkdir -p darbot_tuner/web_app/reference

# Create an empty canbus.json file if it doesn't exist
RUN if [ ! -f darbot_tuner/web_app/reference/canbus.json ]; then \
        echo '{"data": []}' > darbot_tuner/web_app/reference/canbus.json; \
    fi

# Install the package
RUN pip install --trusted-host pypi.org --trusted-host pypi.python.org --trusted-host files.pythonhosted.org -e .

# Run the container installation to create placeholders
RUN python install.py --core-only

# Expose the web app port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

# Set the default command
CMD ["python", "darbot_tuner.py", "--web", "--port", "5000"]