-- Seed providers + demo user (only when empty)

INSERT INTO providers (id, name, type, address, phone, lat, lng) VALUES
  (1, 'Citivet Animal Clinic', 'veterinarian', '24 Jalan BP 6/13, Bandar Bukit Puchong', '012-873 1663', 2.9985, 101.6145),
  (2, 'PetDesk Emergency KL', 'veterinarian', '12 Jalan Ampang, Kuala Lumpur', '+603-2110-8800', 3.1589, 101.7116),
  (3, 'NightWatch Vet PJ', 'veterinarian', '88 Jalan Universiti, Petaling Jaya', '+603-7956-2211', 3.1073, 101.6500),
  (4, 'Pawfect Groomers Subang', 'groomer', '5 Persiaran Subang, Subang Jaya', '+603-8023-4455', 3.0645, 101.5851),
  (5, 'Happy Tails Boarding', 'boarder', '21 Jalan SS15/4, Subang Jaya', '+603-5633-1122', 3.0789, 101.5862);

INSERT INTO users (id, phone, name, email, cell_phone, onboarding_done, push_prompted) VALUES
  ('demo-user', '+60123456789', 'Marcus Wong', 'shiquan0327@gmail.com', '+1 (347) 824-5640', 0, 0);

INSERT INTO user_providers (user_id, provider_id) VALUES ('demo-user', 1);

INSERT INTO pets (id, user_id, name, nickname, species, breed, sex, birthdate, weight, img, color, active) VALUES
  (1, 'demo-user', 'Teddy', 'Dydy', 'Dog', 'Mixed', 'Female Spayed', '2025-07-01', '22 lbs',
   'https://images.unsplash.com/photo-1552053831-71594a27632d?w=400&h=300&fit=crop&auto=format', '#c4b5fd', 1);

INSERT INTO todos (id, user_id, pet_id, reminder_type, name, color, due_date, due_time, done) VALUES
  (1, 'demo-user', 1, 'Book Appointment', 'Book Appointment for Teddy', '#ec4899', '2026-07-30', '9:00 AM', 0);

INSERT INTO inbox_items (id, pet, owner, time, symptoms, urgent, breed, age, full_report, status) VALUES
  (1, 'Max', 'Sarah Chen', '9:14 AM', 'Lethargy, not eating for 2 days', 1, 'Labrador Retriever', '4 yrs',
   'Max has been lethargic for two days and stopped eating. Slight fever 39.5°C.', 'pending'),
  (2, 'Cleo', 'Marcus Webb', '8:45 AM', 'Limping on right foreleg', 0, 'Beagle Mix', '2 yrs',
   'Cleo started limping after morning walk. Prefer afternoon appointment.', 'pending'),
  (3, 'Whiskers', 'Priya Nair', '8:02 AM', 'Frequent hairballs', 0, 'Persian Cat', '7 yrs',
   'Hairballs daily this week; vomited twice.', 'pending'),
  (4, 'Thor', 'James O''Brien', 'Yesterday', 'Excessive scratching', 0, 'German Shepherd', '3 yrs',
   'Red patches on belly after new dog food.', 'pending');
