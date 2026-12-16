import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setChatRoomTopic } from "src/api/chat";

// Saves a room's topic (owners only, enforced by set_chat_room_topic) and
// refreshes the rooms list so the new line shows right away.
export function useSetRoomTopic(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (topic: string) => setChatRoomTopic(roomId, topic),
    onSettled: () => qc.invalidateQueries({ queryKey: ["chat", "rooms"] }),
  });
}
