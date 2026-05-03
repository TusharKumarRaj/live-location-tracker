import { kafkaClient } from "../config/kafka-client.js";
import { verifyToken } from "./auth.services.js";

export async function initSocketService(io) {
  const kafkaProducer = kafkaClient.producer();
  await kafkaProducer.connect();

  const kafkaConsumer = kafkaClient.consumer({
    groupId: `socket-server-${process.env.PORT ?? 8000}`,
  });
  await kafkaConsumer.connect();

  await kafkaConsumer.subscribe({
    topics: ["location-updates"],
    fromBeginning: true,
  });

  kafkaConsumer.run({
    eachMessage: async ({ message, heartbeat }) => {
      const data = JSON.parse(message.value.toString());
      console.log(`KafkaConsumer Data Received`, { data });
      io.emit("server:location:update", {
        id: data.id,
        latitude: data.latitude,
        longitude: data.longitude,
      });
      await heartbeat();
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (token) {
      const claims = verifyToken(token);
      if (claims) {
        socket.data.user = {
          name: claims.name || claims.given_name || "User",
          email: claims.email,
        };
      } else {
        socket.data.user = null;
      }
    } else {
      socket.data.user = null;
    }

    next();
  });

  io.on("connection", (socket) => {
    console.log(
      `[Socket:${socket.id}]: Connected`,
      socket.data.user ? `(${socket.data.user.name})` : "(anonymous)"
    );

    socket.on("client:location:update", async (locationData) => {
      if (!socket.data.user) {
        return socket.emit("server:error", { error: "Unauthenticated" });
      }

      const { latitude, longitude } = locationData;
      const identifier = socket.data.user.name;

      console.log(
        `[Socket:${socket.id} - ${identifier}]:client:location:update:`,
        locationData
      );

      await kafkaProducer.send({
        topic: "location-updates",
        messages: [
          {
            key: socket.id,
            value: JSON.stringify({
              id: identifier, // Use user name instead of socket.id for the marker
              latitude,
              longitude,
            }),
          },
        ],
      });
    });
  });
}
