CREATE TABLE `account` (
	`id` varchar(36) NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` timestamp(3),
	`refresh_token_expires_at` timestamp(3),
	`scope` text,
	`password` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL,
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` varchar(36) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`token` varchar(255) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` varchar(36) NOT NULL,
	CONSTRAINT `session_id` PRIMARY KEY(`id`),
	CONSTRAINT `session_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `user_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` varchar(36) NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `verification_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `checklist_sesion` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`usuario_id` varchar(36) NOT NULL,
	`semana_num` tinyint unsigned NOT NULL,
	`sesion` enum('lun','mar','mie','jue','vie','sab') NOT NULL,
	`completada_en` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `checklist_sesion_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_checklist_usuario_semana_sesion` UNIQUE(`usuario_id`,`semana_num`,`sesion`)
);
--> statement-breakpoint
CREATE TABLE `perfil_atleta` (
	`usuario_id` varchar(36) NOT NULL,
	`fecha_nacimiento` date,
	`estatura_cm` smallint unsigned,
	`peso_inicial_kg` decimal(5,2),
	`avatar` enum('hombre','mujer') NOT NULL DEFAULT 'hombre',
	`fecha_inicio_plan` date,
	`fecha_primer_viaje` date,
	`voz_activa` boolean NOT NULL DEFAULT true,
	`velocidad_preferida` decimal(3,2) NOT NULL DEFAULT '1.00',
	`creado_en` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`actualizado_en` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `perfil_atleta_usuario_id` PRIMARY KEY(`usuario_id`)
);
--> statement-breakpoint
CREATE TABLE `registro_entrenamiento` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`usuario_id` varchar(36) NOT NULL,
	`semana_num` tinyint unsigned NOT NULL,
	`fase` tinyint unsigned NOT NULL,
	`ciclo` enum('A','B') NOT NULL,
	`fecha` date,
	`dia` enum('lun','mar','mie','jue','vie','sab','dom') NOT NULL,
	`tipo_sesion` varchar(80) NOT NULL,
	`lugar_altitud` varchar(80),
	`duracion_min` smallint unsigned,
	`rpe` decimal(3,1),
	`peso_corporal_kg` decimal(5,2),
	`cintura_cm` decimal(5,1),
	`detalle` text,
	`carga_principal` varchar(255),
	`dolor_articular` tinyint unsigned,
	`notas` text,
	`creado_en` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`actualizado_en` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `registro_entrenamiento_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `account` ADD CONSTRAINT `account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `checklist_sesion` ADD CONSTRAINT `checklist_sesion_usuario_id_user_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `perfil_atleta` ADD CONSTRAINT `perfil_atleta_usuario_id_user_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `registro_entrenamiento` ADD CONSTRAINT `registro_entrenamiento_usuario_id_user_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `idx_registro_usuario_fecha` ON `registro_entrenamiento` (`usuario_id`,`fecha`);