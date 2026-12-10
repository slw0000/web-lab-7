CREATE TYPE user_role AS ENUM ('USER', 'ADMIN');
CREATE TYPE student_action AS ENUM ('CREATED', 'UPDATED', 'DELETED');

CREATE TABLE students
(
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name             VARCHAR(50) NOT NULL,
    surname          VARCHAR(50) NOT NULL,
    patronymic       VARCHAR(50),

    student_group    VARCHAR(5)  NOT NULL,
    isu_id           VARCHAR(6)  NOT NULL UNIQUE,

    dormitory_number INT,
    room             INT,
    move_in_date     DATE,

    foreigner        BOOLEAN     NOT NULL,
    notes            TEXT,

    CONSTRAINT students_group_format
        CHECK (student_group ~ '^[A-Z][0-9]{4}$'
) ,

    CONSTRAINT students_isu_id_format
        CHECK (isu_id ~ '^[1-9][0-9]{5}$'),

    CONSTRAINT students_dormitory_number_range
        CHECK (dormitory_number BETWEEN 1 AND 100),

    CONSTRAINT students_room_range
        CHECK (room BETWEEN 1 AND 1000),

    CONSTRAINT students_move_in_date_min
        CHECK (move_in_date >= DATE '2000-01-01')
);


CREATE TABLE users
(
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          user_role    NOT NULL
);



CREATE TABLE refresh_tokens
(
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id    BIGINT       NOT NULL
        REFERENCES users (id)
            ON DELETE CASCADE,

    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ  NOT NULL
);



CREATE TABLE IF NOT EXISTS student_outbox
(
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    action       student_action NOT NULL,
    student_id BIGINT NOT NULL CHECK (student_id > 0),
    actor_id   BIGINT NOT NULL CHECK (actor_id > 0),
    
    occurred_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at   TIMESTAMPTZ,
    
    actor_username VARCHAR(50),
    student_isu_id VARCHAR(6)
);