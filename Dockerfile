FROM node:22-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm install

# Copy all source files
COPY . .

# Build the app (React frontend + Express backend)
RUN npm run build

# Expose the port (Render, Cloud Run, Railway all use PORT env var)
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
