-- 去掉简历版本、诊断记录、面试会话、投递台账到 jds 的外键约束。
-- 岗位可能来自在线实时搜索或用户粘贴，未保证已写入 jds 表；
-- 保留外键会让落库直接报 1452 错误。引用完整性改由业务层保证。
-- 仅需在旧库上执行一次，可重复执行。

USE zhiyin;

SET @schema := DATABASE();

SET @stmt := (SELECT IF(COUNT(*) > 0, 'ALTER TABLE resumes DROP FOREIGN KEY fk_resumes_jd', 'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = 'resumes' AND CONSTRAINT_NAME = 'fk_resumes_jd');
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt := (SELECT IF(COUNT(*) > 0, 'ALTER TABLE diagnoses DROP FOREIGN KEY fk_diagnoses_jd', 'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = 'diagnoses' AND CONSTRAINT_NAME = 'fk_diagnoses_jd');
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt := (SELECT IF(COUNT(*) > 0, 'ALTER TABLE interviews DROP FOREIGN KEY fk_interviews_jd', 'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = 'interviews' AND CONSTRAINT_NAME = 'fk_interviews_jd');
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @stmt := (SELECT IF(COUNT(*) > 0, 'ALTER TABLE applications DROP FOREIGN KEY fk_applications_jd', 'DO 0')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = 'applications' AND CONSTRAINT_NAME = 'fk_applications_jd');
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;