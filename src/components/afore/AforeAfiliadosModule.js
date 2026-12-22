import { ProtectedImage } from '../ProtectedAsset';

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabaseClient";
import ModalRegistrarAfiliado from "./ModalRegistrarAfiliado";
import AforeAfiliadoFichaModal from "./AforeAfiliadoFichaModal";

const BUCKET_NAME = "Fotos-Afiliados";

const AforeAfiliadosModule = () => {
  const [afiliados, setAfiliados] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editAfiliado, setEditAfiliado] = useState(null);
  const [ficha, setFicha] = useState(null);

  const [confirmDelete, setConfirmDelete] = useState(null);

  const cargarAfiliados = async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("afore_afiliados")
      .select("*")
      .order("id_afiliado", { ascending: false });

    if (error) {
      setError(error.message);
      setAfiliados([]);
    } else {
      setAfiliados(data || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    cargarAfiliados();
  }, []);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return afiliados;

    return afiliados.filter((a) => {
      const full = `${a.nombre || ""} ${a.apellido_paterno || ""} ${a.apellido_materno || ""}`.toLowerCase();
      return (
        full.includes(q) ||
        (a.email || "").toLowerCase().includes(q) ||
        (a.telefono || "").toLowerCase().includes(q) ||
        (a.estatus || "").toLowerCase().includes(q)
      );
    });
  }, [afiliados, searchTerm]);

  const avatarFallback = (a) => {
    const n1 = (a?.nombre || "A").trim().charAt(0).toUpperCase();
    const n2 = (a?.apellido_paterno || "F").trim().charAt(0).toUpperCase();
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">
        <rect width="100%" height="100%" rx="16" ry="16" fill="#10b981"/>
        <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
              font-family="Arial" font-size="28" fill="#ffffff" font-weight="700">
          ${n1}${n2}
        </text>
      </svg>
    `.trim();
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  const estatusBadge = (estatus) => {
    const e = (estatus || "").toLowerCase();
    if (e === "activo") return "bg-emerald-100 text-emerald-700";
    if (e === "inactivo") return "bg-slate-100 text-slate-700";
    if (e === "bloqueado") return "bg-red-100 text-red-700";
    return "bg-slate-100 text-slate-700";
  };

  const confirmarEliminacion = async () => {
    if (!confirmDelete) return;

    try {
      const { error } = await supabase
        .from("afore_afiliados")
        .delete()
        .eq("id_afiliado", confirmDelete.id_afiliado);

      if (error) throw error;

      setConfirmDelete(null);
      await cargarAfiliados();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="p-3 md:p-6 space-y-6 bg-slate-50 min-h-full">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold text-slate-900">Afiliados AFORE</h2>
          <p className="text-slate-600 mt-1">Administra los afiliados del módulo AFORE.</p>
        </div>

        <button
          onClick={() => {
            setEditAfiliado(null);
            setShowForm(true);
          }}
className="w-full md:w-auto px-5 py-2 bg-blue-600 text-white rounded-xl shadow-md hover:bg-blue-700 transition-all"
        >
          + Nuevo Afiliado
        </button>
      </div>

      {error && (
        <div className="bg-red-100 text-red-700 p-3 rounded-xl border border-red-200">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
        <div className="mb-6">
          <input
            type="text"
            placeholder="Buscar por nombre, correo, teléfono o estatus..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

       {!loading && filtered.length > 0 && (
  <>
    {/* Vista móvil */}
    <div className="md:hidden space-y-3">
      {filtered.map((a) => (
        <div
          key={a.id_afiliado}
          onClick={() => setFicha(a)}
          className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <ProtectedImage
              src={a.foto_url || avatarFallback(a)}
              className="w-14 h-14 rounded-full object-cover border shrink-0"
              alt="foto"
            />

            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                Afiliado #{a.id_afiliado}
              </p>

              <p className="font-semibold text-slate-900 break-words">
                {a.nombre} {a.apellido_paterno} {a.apellido_materno}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs text-slate-500">Correo electrónico</p>
              <p className="text-sm font-medium text-slate-800 break-all">
                {a.email || "-"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Teléfono</p>
              <p className="text-sm font-medium text-slate-800">
                {a.telefono || "-"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Estatus</p>
              <span
                className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-medium ${estatusBadge(
                  a.estatus
                )}`}
              >
                {a.estatus || "Sin estatus"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFicha(a);
              }}
              className="w-full px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium"
            >
              Ver detalles
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditAfiliado(a);
                setShowForm(true);
              }}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium"
            >
              Editar
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmDelete(a);
              }}
              className="w-full px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium"
            >
              Eliminar
            </button>
          </div>
        </div>
      ))}
    </div>

    {/* Vista escritorio */}
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-200 text-slate-700">
            <th className="py-3 px-4">Foto</th>
            <th className="py-3 px-4">ID</th>
            <th className="py-3 px-4">Nombre Completo</th>
            <th className="py-3 px-4">Email</th>
            <th className="py-3 px-4">Teléfono</th>
            <th className="py-3 px-4">Estatus</th>
            <th className="py-3 px-4">Acciones</th>
          </tr>
        </thead>

        <tbody>
          {filtered.map((a) => (
            <tr
              key={a.id_afiliado}
              className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
              onClick={() => setFicha(a)}
            >
              <td className="py-4 px-4">
                <ProtectedImage
                  src={a.foto_url || avatarFallback(a)}
                  className="w-10 h-10 rounded-full object-cover border"
                  alt="foto"
                />
              </td>

              <td className="py-4 px-4">
                {a.id_afiliado}
              </td>

              <td className="py-4 px-4 font-medium">
                {a.nombre} {a.apellido_paterno} {a.apellido_materno}
              </td>

              <td className="py-4 px-4">
                {a.email}
              </td>

              <td className="py-4 px-4">
                {a.telefono || "-"}
              </td>

              <td className="py-4 px-4">
                <span
                  className={`px-3 py-1 rounded-full text-xs ${estatusBadge(
                    a.estatus
                  )}`}
                >
                  {a.estatus}
                </span>
              </td>

              <td
                className="py-4 px-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setEditAfiliado(a);
                      setShowForm(true);
                    }}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                  >
                    ✏️
                  </button>

                  <button
                    onClick={() => setConfirmDelete(a)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    🗑️
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
)}
      </div>

      {showForm && (
        <ModalRegistrarAfiliado
          bucketName={BUCKET_NAME}
          modo={editAfiliado ? "edit" : "new"}
          afiliado={editAfiliado}
          onClose={() => {
            setShowForm(false);
            setEditAfiliado(null);
          }}
          onSaved={async () => {
            setShowForm(false);
            setEditAfiliado(null);
            await cargarAfiliados();
          }}
        />
      )}

      {ficha && (
        <AforeAfiliadoFichaModal
          afiliado={ficha}
          onClose={() => setFicha(null)}
          bucketName={BUCKET_NAME}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-xl font-semibold mb-4">Confirmar Eliminación</h3>
            <p className="mb-6">
              ¿Estás seguro de eliminar al afiliado{" "}
              <span className="font-semibold">
                {confirmDelete.nombre} {confirmDelete.apellido_paterno} {confirmDelete.apellido_materno}
              </span>
              ? Esta acción es irreversible.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-200"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarEliminacion}
                className="px-4 py-2 rounded-xl bg-red-600 text-white"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AforeAfiliadosModule;

