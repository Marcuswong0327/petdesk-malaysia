-- PetDesk Malaysia — Supabase seed data
-- Run after schema.supabase.sql in SQL Editor

INSERT INTO providers (name, type, address, phone, lat, lng) VALUES
  ('Citivet Animal Clinic', 'veterinarian', '24 Jalan BP 6/13, Bandar Bukit Puchong', '012-873 1663', 2.9985, 101.6145),
  ('PetDesk Emergency KL', 'veterinarian', '12 Jalan Ampang, Kuala Lumpur', '+603-2110-8800', 3.1589, 101.7116),
  ('NightWatch Vet PJ', 'veterinarian', '88 Jalan Universiti, Petaling Jaya', '+603-7956-2211', 3.1073, 101.6500),
  ('Pawfect Groomers Subang', 'groomer', '5 Persiaran Subang, Subang Jaya', '+603-8023-4455', 3.0645, 101.5851),
  ('Happy Tails Boarding', 'boarder', '21 Jalan SS15/4, Subang Jaya', '+603-5633-1122', 3.0789, 101.5862);
