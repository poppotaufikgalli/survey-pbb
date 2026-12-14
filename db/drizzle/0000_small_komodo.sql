-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE SEQUENCE "public"."stg_batas_kelurahan_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."stg_batas_rtrw_objectid_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."user_wilayah_scopes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."lampiran_dokumen_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."relasi_persil_nop_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."riwayat_verifikasi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."stg_persil_shp_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."stg_bukit_cermin_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "persil_bpn" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"nib_bpn" varchar(32),
	"kode_wilayah" varchar(16),
	"kode_kelurahan" varchar(10) NOT NULL,
	"kode_rw" varchar(3),
	"kode_rt" varchar(3),
	"luas_bpn_m2" numeric(12, 2),
	"status_pendataan" varchar(25) DEFAULT 'belum_terdata' NOT NULL,
	"jumlah_pengajuan" smallint DEFAULT 0 NOT NULL,
	"nop_utama" char(18),
	"geom" geometry(MultiPolygon,4326) NOT NULL,
	"geom_3857" geometry(MultiPolygon,3857) GENERATED ALWAYS AS (st_transform(geom, 3857)) STORED,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"tipe_hak_bpn" varchar(30),
	"nomor_hak_bpn" varchar(60),
	"objectid_shp" bigint,
	"kode_kecamatan" varchar(10),
	CONSTRAINT "persil_bpn_status_pendataan_check" CHECK ((status_pendataan)::text = ANY ((ARRAY['belum_terdata'::character varying, 'menunggu_verifikasi_rt'::character varying, 'menunggu_verifikasi_admin'::character varying, 'perlu_revisi'::character varying, 'konflik_ganda'::character varying, 'terverifikasi'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "wilayah_administrasi" (
	"kode_wilayah" varchar(16) PRIMARY KEY NOT NULL,
	"kode_kecamatan" varchar(7) NOT NULL,
	"kode_kelurahan" varchar(10) NOT NULL,
	"kode_rw" varchar(3),
	"kode_rt" varchar(3),
	"nama_kecamatan" varchar(100) NOT NULL,
	"nama_kelurahan" varchar(100) NOT NULL,
	"bbox_geom" geometry(Polygon,4326),
	"geom" geometry(MultiPolygon,4326)
);
--> statement-breakpoint
CREATE TABLE "pengajuan_data_pbb" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"persil_id" bigint,
	"submitted_by_user_id" bigint,
	"sumber_pengisi" varchar(20) NOT NULL,
	"nop_input" char(18) NOT NULL,
	"nama_pemilik" varchar(150) NOT NULL,
	"nomor_shm" varchar(60),
	"nomor_nib" varchar(32),
	"nomor_telp" varchar(25) NOT NULL,
	"nik_encrypted" "bytea" NOT NULL,
	"nik_hash" char(64) NOT NULL,
	"nik_masked" varchar(20) NOT NULL,
	"lokasi_pengisi" geometry(Point,4326),
	"jarak_ke_persil_m" numeric(10, 2),
	"status_verifikasi" varchar(25) DEFAULT 'menunggu_rt' NOT NULL,
	"catatan_verifikator" text,
	"verified_by_rt_id" bigint,
	"verified_rt_at" timestamp with time zone,
	"verified_by_admin_id" bigint,
	"verified_admin_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kode_rw" varchar(3),
	"kode_rt" varchar(3),
	"foto_bukti_path" varchar(255),
	"kode_wilayah" varchar(20),
	"nama_kecamatan" varchar(120),
	"nama_kelurahan" varchar(120),
	"nama_pemilik_objek_pajak" varchar(150),
	"alamat" text,
	"nomor_wa" varchar(30),
	"lokasi_objek" geometry(Point,4326),
	"device_info" jsonb,
	CONSTRAINT "pengajuan_data_pbb_sumber_pengisi_check" CHECK ((sumber_pengisi)::text = ANY ((ARRAY['pemilik_rumah'::character varying, 'rt'::character varying, 'petugas_lapangan'::character varying])::text[])),
	CONSTRAINT "pengajuan_data_pbb_nop_input_check" CHECK (nop_input ~ '^[0-9]{18}$'::text),
	CONSTRAINT "pengajuan_data_pbb_status_verifikasi_check" CHECK ((status_verifikasi)::text = ANY ((ARRAY['draft'::character varying, 'menunggu_rt'::character varying, 'ditolak_rt'::character varying, 'disetujui_rt'::character varying, 'ditolak_admin'::character varying, 'terverifikasi_final'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"username" varchar(60) NOT NULL,
	"password_hash" text NOT NULL,
	"nama_lengkap" varchar(120) NOT NULL,
	"role" varchar(30) DEFAULT 'admin' NOT NULL,
	"kode_wilayah" varchar(20),
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_users_username_key" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "persil_bpn" ADD CONSTRAINT "persil_bpn_kode_wilayah_fkey" FOREIGN KEY ("kode_wilayah") REFERENCES "public"."wilayah_administrasi"("kode_wilayah") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_data_pbb" ADD CONSTRAINT "pengajuan_data_pbb_persil_id_fkey" FOREIGN KEY ("persil_id") REFERENCES "public"."persil_bpn"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_persil_bpn_geom" ON "persil_bpn" USING gist ("geom" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_persil_bpn_nib" ON "persil_bpn" USING btree ("nib_bpn" text_ops);--> statement-breakpoint
CREATE INDEX "idx_persil_geom_3857_gist" ON "persil_bpn" USING gist ("geom_3857" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_persil_geom_4326_gist" ON "persil_bpn" USING gist ("geom" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_persil_nib" ON "persil_bpn" USING btree ("nib_bpn" text_ops) WHERE (nib_bpn IS NOT NULL);--> statement-breakpoint
CREATE INDEX "idx_persil_nop_utama" ON "persil_bpn" USING btree ("nop_utama" bpchar_ops) WHERE (nop_utama IS NOT NULL);--> statement-breakpoint
CREATE INDEX "idx_persil_wilayah_status" ON "persil_bpn" USING btree ("kode_kelurahan" text_ops,"kode_rw" text_ops,"kode_rt" text_ops,"status_pendataan" text_ops);--> statement-breakpoint
CREATE INDEX "idx_wilayah_bbox_gist" ON "wilayah_administrasi" USING gist ("bbox_geom" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_wilayah_geom_gist" ON "wilayah_administrasi" USING gist ("geom" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_wilayah_kel_rw_rt" ON "wilayah_administrasi" USING btree ("kode_kelurahan" text_ops,"kode_rw" text_ops,"kode_rt" text_ops);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_kode_wilayah_rw_rt" ON "pengajuan_data_pbb" USING btree ("kode_wilayah" text_ops,"kode_rw" text_ops,"kode_rt" text_ops);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_lokasi_objek" ON "pengajuan_data_pbb" USING gist ("lokasi_objek" gist_geometry_ops_2d);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_nik_hash" ON "pengajuan_data_pbb" USING btree ("nik_hash" bpchar_ops);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_nop" ON "pengajuan_data_pbb" USING btree ("nop_input" bpchar_ops);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_persil" ON "pengajuan_data_pbb" USING btree ("persil_id" int8_ops,"status_verifikasi" int8_ops);--> statement-breakpoint
CREATE INDEX "idx_pengajuan_user" ON "pengajuan_data_pbb" USING btree ("submitted_by_user_id" int8_ops,"created_at" int8_ops);
*/