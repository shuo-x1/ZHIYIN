CREATE DATABASE IF NOT EXISTS zhiyin DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zhiyin;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  display_name VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id VARCHAR(64) PRIMARY KEY,
  target_category VARCHAR(100),
  target_role VARCHAR(100) NOT NULL,
  target_city VARCHAR(100),
  salary_range VARCHAR(100),
  skills TEXT,
  projects MEDIUMTEXT,
  experience MEDIUMTEXT,
  exclusions TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS jds (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  company VARCHAR(255) NOT NULL,
  location VARCHAR(255),
  salary VARCHAR(255),
  category VARCHAR(100),
  jd_text MEDIUMTEXT NOT NULL,
  keywords JSON,
  source_url TEXT NOT NULL,
  source_name VARCHAR(255) NOT NULL,
  published_at VARCHAR(64),
  collected_at VARCHAR(64) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS resumes (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  version_name VARCHAR(255) NOT NULL,
  content MEDIUMTEXT NOT NULL,
  target_jd_id VARCHAR(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_resumes_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS diagnoses (
  id VARCHAR(64) PRIMARY KEY,
  resume_id VARCHAR(64),
  jd_id VARCHAR(64),
  score INT NOT NULL,
  gap_json JSON,
  suggestions_json JSON,
  result_json JSON,
  provider VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_diagnoses_resume FOREIGN KEY (resume_id) REFERENCES resumes(id)
);

CREATE TABLE IF NOT EXISTS consultations (
  id VARCHAR(64) PRIMARY KEY,
  diagnosis_id VARCHAR(64),
  provider VARCHAR(50),
  opinions_json JSON,
  conflicts_json JSON,
  decision TEXT,
  diagnosis_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_consultations_diagnosis FOREIGN KEY (diagnosis_id) REFERENCES diagnoses(id)
);

CREATE TABLE IF NOT EXISTS interviews (
  id VARCHAR(64) PRIMARY KEY,
  resume_id VARCHAR(64),
  jd_id VARCHAR(64),
  status VARCHAR(30) NOT NULL,
  readiness_score INT,
  report_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_interviews_resume FOREIGN KEY (resume_id) REFERENCES resumes(id)
);

CREATE TABLE IF NOT EXISTS applications (
  id VARCHAR(64) PRIMARY KEY,
  resume_id VARCHAR(64),
  jd_id VARCHAR(64) NOT NULL,
  job_title VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'saved',
  feedback TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_applications_resume FOREIGN KEY (resume_id) REFERENCES resumes(id)
);