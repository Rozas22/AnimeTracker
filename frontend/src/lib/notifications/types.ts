export interface AppNotification {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  url: string | null;
  imageUrl: string | null;
  createdAt: string;
  read: boolean;
}
