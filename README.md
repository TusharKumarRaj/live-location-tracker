# Live Location Tracker

## Project Overview
A real-time live location tracking system where authenticated users can share their current location and see other users moving on a map. This system demonstrates high-throughput event processing using Apache Kafka and real-time broadcasting using Socket.IO.

## Tech Stack
- Frontend: HTML, CSS, JavaScript, Leaflet.js
- Backend: Node.js, Express.js
- Real-time Communication: Socket.IO
- Message Broker / Event Stream: Apache Kafka (running via Docker)
- Authentication: OIDC / OAuth 2.0

## System Architecture

### Socket Event Flow
1. The client establishes a connection to the Socket.IO server.
2. The server authenticates the socket connection to ensure only logged-in users can participate.
3. The client's browser fetches geolocation data and emits a `client:location:update` event at regular intervals (e.g., every 10 seconds).
4. The server receives this socket event and, instead of broadcasting immediately, acts as a Kafka Producer, publishing the location payload to a Kafka topic.
5. A Kafka Consumer residing in the Socket server listens to this topic. Upon receiving the validated event, it broadcasts a `server:location:update` event to all connected clients.
6. The frontend receives the broadcast and updates the corresponding user markers on the Leaflet map.

### Kafka Event Flow
1. **Producer:** The Express server acts as a producer. When a socket event containing location data is received, it publishes a message to the `location-updates` topic. The message key is the User ID, ensuring ordered processing per user.
2. **Consumer Group 1 (Socket Broadcaster):** The Socket server consumes messages from the `location-updates` topic and broadcasts them to active WebSocket connections.
3. **Consumer Group 2 (Database Processor):** A separate worker (`src/services/database-processor.js`) belongs to an independent consumer group. It consumes the same messages from the `location-updates` topic to log or persist the location history. This architecture is crucial for high-throughput systems: it decouples heavy database write operations from the lightweight, real-time socket broadcasting, preventing database latency from slowing down the live map.

## Setup Steps

### Prerequisites
- Node.js (v18 or higher recommended)
- Docker and Docker Compose

### Installation
1. Clone the repository.
2. Run `npm install` to install all required dependencies.
3. Start the Kafka infrastructure using Docker:
   ```bash
   docker-compose up -d
   ```
4. Setup the required Kafka topics (this will create the `location-updates` topic):
   ```bash
   npm run kafka:setup
   ```
5. Start the main backend server:
   ```bash
   npm run dev
   ```
6. Open a separate terminal and start the database processor microservice:
   ```bash
   node src/services/database-processor.js
   ```

## Environment Variables
Create a `.env` file in the root directory based on the provided `.env.example`. You will need to populate it with the following:

- `PORT`: Port for the Express server (default: 9000)
- `KAFKA_BROKER`: Address of the Kafka broker (default: localhost:9092)
- `ISSUER`: Your OIDC provider URL
- `CLIENT_ID`: Your OIDC Client ID
- `CLIENT_SECRET`: Your OIDC Client Secret
- `REDIRECT_URI`: The callback URL for OAuth flow

## OIDC Auth Setup
1. Register a new application with your preferred OIDC provider (e.g., Auth0, Keycloak, Kinde).
2. Obtain your specific Client ID, Client Secret, and Issuer URL.
3. Add the callback URL (e.g., `http://localhost:9000/callback`) to the allowed redirect URIs in your provider's dashboard.
4. The system is designed to use these credentials to authenticate users before allowing WebSocket connections.

## Assumptions and Limitations
- **Database Persistence:** The database processor currently simulates database writes by logging events to the console. In a full production environment, this consumer would execute batch inserts into a spatial or time-series database (e.g., PostgreSQL with PostGIS).
- **Stale Users:** Disconnected users currently remain on the map. A production system would implement a TTL (Time To Live) or a heartbeat check to remove markers for users who haven't sent a location update within a specified timeframe.
- **Kafka Setup:** Kafka is configured with a single broker and basic settings for local development.

