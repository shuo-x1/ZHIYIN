-- 为已有数据库补充持久化字段；仅需在旧库上执行一次。

USE zhiyin;

ALTER TABLE applications
  ADD COLUMN job_title VARCHAR(255) NOT NULL DEFAULT '' AFTER jd_id;

ALTER TABLE consultations
  ADD COLUMN provider VARCHAR(50) AFTER diagnosis_id,
  ADD COLUMN diagnosis_json JSON AFTER decision;