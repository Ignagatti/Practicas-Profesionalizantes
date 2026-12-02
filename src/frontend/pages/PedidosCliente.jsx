import { useEffect, useState, useRef } from "react";
import {
  Search,
  Plus,
  Eye,
  X,
  DollarSign,
  Package,
  Edit,
  Trash2,
  Download,
  FileText,
  Calendar,
  AlertCircle,
} from "lucide-react";
import {
  parseMoney,
  roundMoney,
  addMoney,
  subMoney,
  multMoney,
  formatMoney,
  formatDate
} from "../utils/currencyUtils";
import { API_URL } from "../config/apiConfig.js";

const ESTADOS_PAGO = ["pendiente", "parcial", "pagado"];
const ESTADOS_FACTURACION = ["no_se_factura", "sin_factura", "se_factura"];

function obtenerFechaActualISO() {
  const hoy = new Date();
  const offset = hoy.getTimezoneOffset();
  const fechaLocal = new Date(hoy.getTime() - offset * 60000);
  return fechaLocal.toISOString().split("T")[0];
}

function sumarDiasISO(fechaISO, dias) {
  const fechaBase = fechaISO || obtenerFechaActualISO();
  const fecha = new Date(`${fechaBase}T00:00:00`);
  fecha.setDate(fecha.getDate() + dias);
  return fecha.toISOString().split("T")[0];
}

function obtenerRangoFechas(fechaDesde, fechaHasta) {
  const fechaActual = obtenerFechaActualISO();

  if (!fechaDesde && !fechaHasta) {
    return {
      desde: "",
      hasta: "",
    };
  }

  if (fechaDesde && fechaHasta) {
    return {
      desde: fechaDesde <= fechaHasta ? fechaDesde : fechaHasta,
      hasta: fechaDesde <= fechaHasta ? fechaHasta : fechaDesde,
    };
  }

  if (fechaDesde && !fechaHasta) {
    return {
      desde: fechaDesde,
      hasta: fechaActual,
    };
  }

  if (!fechaDesde && fechaHasta) {
    return {
      desde: "",
      hasta: fechaHasta,
    };
  }

  return {
    desde: "",
    hasta: "",
  };
}

function clonarPedido(pedido) {
  return JSON.parse(JSON.stringify(pedido));
}

function formatearPrecio(valor) {
  return formatMoney(valor);
}

function formatearFecha(fecha) {
  return formatDate(fecha);
}

function formatearEstado(texto) {
  const estados = {
    pendiente: "Pendiente",
    parcial: "Parcial",
    pagado: "Pagado",
    no_se_factura: "No se factura",
    sin_factura: "Pendiente de facturación",
    se_factura: "Facturado",
  };

  return estados[texto] || texto || "-";
}

function getNombreCliente(pedido) {
  if (!pedido) return "-";
  const nombre = (pedido.nombre || pedido.Nombre || "").trim();
  const apellido = (pedido.apellido || pedido.Apellido || "").trim();
  const contacto = `${nombre} ${apellido}`.trim();
  const razonSocial = (pedido.razon_social || pedido.Razon_Social || "").trim();

  return contacto || razonSocial || "-";
}

function getDescripcionProducto(producto) {
  if (!producto) return "-";
  return [
    producto.modelo || producto.Modelo,
    producto.tela || producto.Tela,
    producto.color_lustre || producto.Color_Lustre,
  ]
    .filter(Boolean)
    .join(" - ");
}

function getSubtotalProducto(producto) {
  if (!producto) return 0;
  const precio = roundMoney(parseMoney(producto.precio ?? producto.Precio ?? 0));
  const cantidad = Number(producto.cantidad ?? producto.Cantidad ?? 1);

  return roundMoney(multMoney(precio, cantidad));
}

function calcularTotalPedido(productos = []) {
  if (!Array.isArray(productos)) return 0;
  return productos.reduce((total, producto) => {
    return addMoney(total, getSubtotalProducto(producto));
  }, 0);
}

function getEstadoPagoInfo(estado) {
  if (estado === "pagado") {
    return {
      label: "Pago",
      color: "bg-green-100 text-green-700",
    };
  }

  if (estado === "parcial") {
    return {
      label: "Parcial",
      color: "bg-yellow-100 text-yellow-700",
    };
  }

  return {
    label: "Pend.",
    color: "bg-red-100 text-red-700",
  };
}

function getEstadoFacturaInfo(pedido) {
  const estado = pedido.estado_facturacion || pedido.Estado_Facturacion;
  if (estado === "se_factura") {
    return {
      label: "Facturado",
      color: "bg-green-100 text-green-700",
    };
  }

  if (estado === "sin_factura") {
    return {
      label: "Pendiente de facturación",
      color: "bg-yellow-100 text-yellow-700",
    };
  }

  return {
    label: "No se factura",
    color: "bg-gray-100 text-gray-700",
  };
}

function normalizarPedido(pedido) {
  return {
    id_pedido: pedido.id_pedido ?? pedido.Id_Pedido,
    fecha_generacion: pedido.fecha_generacion ?? pedido.Fecha_Generacion,
    vencimiento: pedido.vencimiento ?? pedido.Vencimiento,
    observaciones: pedido.observaciones ?? pedido.Observaciones,
    precio_total: pedido.precio_total ?? pedido.Precio_Total ?? 0,
    estado_facturacion:
      pedido.estado_facturacion ?? pedido.Estado_Facturacion ?? "no_se_factura",
    nro_factura: pedido.nro_factura ?? pedido.Nro_Factura ?? null,
    pdf_factura_url: pedido.pdf_factura_url ?? pedido.Pdf_Factura_Url ?? null,
    pdf_factura_nombre:
      pedido.pdf_factura_nombre ?? pedido.Pdf_Factura_Nombre ?? null,
    monto_adeudado: pedido.monto_adeudado ?? pedido.Monto_Adeudado ?? 0,
    estado_pago: pedido.estado_pago ?? pedido.Estado_Pago ?? "pendiente",
    id_cliente: pedido.id_cliente ?? pedido.Id_Cliente,
    nombre: pedido.nombre ?? pedido.Nombre,
    apellido: pedido.apellido ?? pedido.Apellido,
    razon_social: pedido.razon_social ?? pedido.Razon_Social,
    productos: Array.isArray(pedido.productos)
      ? pedido.productos.map(normalizarProducto)
      : [],
  };
}

function normalizarProducto(producto) {
  return {
    id_producto: producto.id_producto ?? producto.Id_Producto,
    modelo: producto.modelo ?? producto.Modelo,
    tela: producto.tela ?? producto.Tela,
    color_lustre: producto.color_lustre ?? producto.Color_Lustre,
    estado: producto.estado ?? producto.Estado,
    cantidad: producto.cantidad ?? producto.Cantidad ?? 1,
    precio: producto.precio ?? producto.Precio ?? 0,
    id_cliente: producto.id_cliente ?? producto.Id_Cliente,
  };
}

export function PedidosCliente({ tipoVista, setTipoVista }) {
  const fechaActual = obtenerFechaActualISO();

  const [pedidos, setPedidos] = useState([]);
  const [clientes, setClientes] = useState([]);

  const [productosDisponibles, setProductosDisponibles] = useState([]);
  const [productosDisponiblesEdicion, setProductosDisponiblesEdicion] =
    useState([]);
  const [productoEdicionSeleccionado, setProductoEdicionSeleccionado] =
    useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [filterEstado, setFilterEstado] = useState("todos");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");

  const [cargando, setCargando] = useState(true);
  const isInitialMount = useRef(true);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('acuaber:cambiar_titulo', { detail: 'Gestión de Pedidos - Clientes' }));
  }, []);

  const [mensajeError, setMensajeError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");

  const [mensajeErrorAddModal, setMensajeErrorAddModal] = useState("");
  const [mensajeExitoAddModal, setMensajeExitoAddModal] = useState("");
  const [fieldErrorsAdd, setFieldErrorsAdd] = useState({});

  const [mensajeErrorModal, setMensajeErrorModal] = useState("");
  const [mensajeExitoModal, setMensajeExitoModal] = useState("");

  const addModalScrollRef = useRef(null);
  const detailModalScrollRef = useRef(null);

  const scrollToTopAddModal = () => {
    setTimeout(() => {
      addModalScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }, 50);
  };

  const scrollToTopDetailModal = () => {
    setTimeout(() => {
      detailModalScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }, 50);
  };

  const [showAddModal, setShowAddModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);

  const [selectedPedido, setSelectedPedido] = useState(null);
  const [pedidoOriginal, setPedidoOriginal] = useState(null);
  const [isEditingPedido, setIsEditingPedido] = useState(false);

  const [newPedido, setNewPedido] = useState({
    Id_Cliente: "",
    Fecha_Generacion: fechaActual,
    Vencimiento: sumarDiasISO(fechaActual, 30),
    Observaciones: "",
    Estado_Facturacion: "no_se_factura",
    Nro_Factura: "",
    Pdf_Factura_File: null,
    Pdf_Factura_Nombre: "",
    Estado_Pago: "pendiente",
    productos: [],
  });

  const cargarPedidos = async () => {
    try {
      setCargando(true);
      setMensajeError("");

      const params = new URLSearchParams();

      if (searchTerm.trim()) {
        params.append("search", searchTerm.trim());
      }

      const rangoFechas = obtenerRangoFechas(fechaDesde, fechaHasta);

      if (rangoFechas.desde) {
        params.append("fechaDesde", rangoFechas.desde);
      }

      if (rangoFechas.hasta) {
        params.append("fechaHasta", rangoFechas.hasta);
      }

      const res = await fetch(`${API_URL}/pedidos?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al obtener pedidos");
      }

      setPedidos(data.map(normalizarPedido));
    } catch (error) {
      setMensajeError(error.message);
    } finally {
      setCargando(false);
    }
  };

  const cargarClientes = async () => {
    try {
      const res = await fetch(`${API_URL}/clientes`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al obtener clientes");
      }

      setClientes(data);
    } catch (error) {
      setMensajeError(error.message);
    }
  };

  const cargarProductosDisponibles = async (idCliente) => {
    if (!idCliente) {
      setProductosDisponibles([]);
      return;
    }

    try {
      const res = await fetch(
        `${API_URL}/pedidos/productos-disponibles/${idCliente}`
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al obtener productos disponibles");
      }

      setProductosDisponibles(data.map(normalizarProducto));
    } catch (error) {
      setMensajeError(error.message);
    }
  };

  const cargarProductosDisponiblesEdicion = async (pedido) => {
    if (!pedido) return;

    try {
      const res = await fetch(
        `${API_URL}/pedidos/productos-disponibles/${pedido.id_cliente}`
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al obtener productos disponibles");
      }

      const productosActuales = new Set(
        pedido.productos.map((producto) => Number(producto.id_producto))
      );

      const disponibles = data
        .map(normalizarProducto)
        .filter(
          (producto) => !productosActuales.has(Number(producto.id_producto))
        );

      setProductosDisponiblesEdicion(disponibles);
    } catch (error) {
      setMensajeErrorModal(error.message);
    }
  };

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      cargarPedidos();
      return;
    }

    const timeout = setTimeout(() => {
      cargarPedidos();
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchTerm, fechaDesde, fechaHasta]);

  useEffect(() => {
    cargarClientes();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowAddModal(false);
        setShowViewModal(false);
        setShowConfirmDeleteModal(false);
        setIsEditingPedido(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const abrirModalAgregar = () => {
    const hoy = obtenerFechaActualISO();

    setMensajeError("");
    setMensajeExito("");
    setMensajeErrorAddModal("");
    setMensajeExitoAddModal("");
    setFieldErrorsAdd({});
    setProductosDisponibles([]);

    setNewPedido({
      Id_Cliente: "",
      Fecha_Generacion: hoy,
      Vencimiento: sumarDiasISO(hoy, 30),
      Observaciones: "",
      Estado_Facturacion: "no_se_factura",
      Nro_Factura: "",
      Pdf_Factura_File: null,
      Pdf_Factura_Nombre: "",
      Estado_Pago: "pendiente",
      productos: [],
    });

    setShowAddModal(true);
  };

  const handleSeleccionarCliente = async (idCliente) => {
    setNewPedido({
      ...newPedido,
      Id_Cliente: idCliente,
      productos: [],
    });

    await cargarProductosDisponibles(idCliente);
  };

  const handleCambiarFechaGeneracion = (fecha) => {
    const fechaFinal = fecha || obtenerFechaActualISO();

    setNewPedido({
      ...newPedido,
      Fecha_Generacion: fechaFinal,
      Vencimiento: newPedido.Vencimiento || sumarDiasISO(fechaFinal, 30),
    });
  };

  const actualizarFacturacionNuevoPedido = (estadoFacturacion) => {
    setNewPedido({
      ...newPedido,
      Estado_Facturacion: estadoFacturacion,
      Nro_Factura:
        estadoFacturacion === "no_se_factura" ? "" : newPedido.Nro_Factura,
      Pdf_Factura_File:
        estadoFacturacion === "no_se_factura"
          ? null
          : newPedido.Pdf_Factura_File,
      Pdf_Factura_Nombre:
        estadoFacturacion === "no_se_factura"
          ? ""
          : newPedido.Pdf_Factura_Nombre,
    });
  };

  const actualizarFacturacionPedidoSeleccionado = (estadoFacturacion) => {
    if (!selectedPedido) return;

    setSelectedPedido({
      ...selectedPedido,
      estado_facturacion: estadoFacturacion,
      nro_factura:
        estadoFacturacion === "no_se_factura"
          ? ""
          : selectedPedido.nro_factura || "",
      pdf_factura_url:
        estadoFacturacion === "no_se_factura"
          ? null
          : selectedPedido.pdf_factura_url,
      pdf_factura_nombre:
        estadoFacturacion === "no_se_factura"
          ? null
          : selectedPedido.pdf_factura_nombre,
      pdf_factura_file:
        estadoFacturacion === "no_se_factura"
          ? null
          : selectedPedido.pdf_factura_file || null,
      eliminar_pdf_factura:
        estadoFacturacion === "no_se_factura"
          ? true
          : selectedPedido.eliminar_pdf_factura || false,
    });

    setMensajeErrorModal("");
    setMensajeExitoModal("");
  };

  const handleArchivoFacturaNuevo = (file) => {
    if (!file) return;

    setNewPedido({
      ...newPedido,
      Pdf_Factura_File: file,
      Pdf_Factura_Nombre: file.name,
    });
  };

  const handleArchivoFacturaSeleccionado = (file) => {
    if (!file || !selectedPedido) return;

    setSelectedPedido({
      ...selectedPedido,
      pdf_factura_file: file,
      pdf_factura_nombre: file.name,
      eliminar_pdf_factura: false,
    });

    setMensajeErrorModal("");
    setMensajeExitoModal(
      "PDF de factura actualizado. Guardá los cambios para confirmar."
    );
  };

  const eliminarPdfFacturaPedido = () => {
    if (!selectedPedido) return;

    setSelectedPedido({
      ...selectedPedido,
      pdf_factura_url: null,
      pdf_factura_nombre: null,
      pdf_factura_file: null,
      eliminar_pdf_factura: true,
    });

    setMensajeErrorModal("");
    setMensajeExitoModal(
      "PDF de factura eliminado. Guardá los cambios para confirmar."
    );
  };

  const toggleProducto = (idProducto) => {
    const existe = newPedido.productos.includes(idProducto);

    setNewPedido({
      ...newPedido,
      productos: existe
        ? newPedido.productos.filter((id) => id !== idProducto)
        : [...newPedido.productos, idProducto],
    });
  };

  const calcularTotalNuevoPedido = () => {
    let subtotal = productosDisponibles
      .filter((producto) => newPedido.productos.includes(producto.id_producto))
      .reduce((total, producto) => total + getSubtotalProducto(producto), 0);

    if (newPedido.Estado_Facturacion === "se_factura" || newPedido.Estado_Facturacion === "sin_factura") {
      subtotal = subtotal * 1.21;
    }
    
    return subtotal;
  };

  const subirFacturaPedido = async (idPedido, datosFactura) => {
    const formData = new FormData();

    formData.append("Estado_Facturacion", datosFactura.estadoFacturacion);
    formData.append("Nro_Factura", datosFactura.nroFactura || "");

    if (datosFactura.archivoPdf) {
      formData.append("Pdf_Factura", datosFactura.archivoPdf);
    }

    const res = await fetch(`${API_URL}/pedidos/${idPedido}/factura`, {
      method: "PUT",
      body: formData,
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Error al guardar la factura");
    }

    return data;
  };

  const eliminarPdfFacturaBackend = async (idPedido) => {
    const res = await fetch(`${API_URL}/pedidos/${idPedido}/factura/pdf`, {
      method: "DELETE",
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Error al eliminar el PDF de factura");
    }

    return data;
  };

  const handleCreatePedido = async (e) => {
    e.preventDefault();

    const errors = {};
    if (!newPedido.Id_Cliente) {
      errors.Id_Cliente = "Debe seleccionar un cliente.";
    }
    if (newPedido.productos.length === 0) {
      errors.productos = "Debe seleccionar al menos un producto.";
    }

    setFieldErrorsAdd(errors);

    if (Object.keys(errors).length > 0) {
      setMensajeErrorAddModal("Por favor complete los campos obligatorios.");
      scrollToTopAddModal();
      return;
    }

    try {
      setMensajeErrorAddModal("");
      setMensajeExitoAddModal("");

      const estadoFacturacionFinal =
        newPedido.Estado_Facturacion === "no_se_factura"
          ? "no_se_factura"
          : newPedido.Nro_Factura && newPedido.Nro_Factura.trim()
            ? "se_factura"
            : "sin_factura";

      const body = {
        Id_Cliente: Number(newPedido.Id_Cliente),
        Fecha_Generacion: newPedido.Fecha_Generacion || obtenerFechaActualISO(),
        Vencimiento:
          newPedido.Vencimiento ||
          sumarDiasISO(
            newPedido.Fecha_Generacion || obtenerFechaActualISO(),
            30
          ),
        Observaciones: newPedido.Observaciones || null,
        Estado_Facturacion: estadoFacturacionFinal,
        Nro_Factura:
          estadoFacturacionFinal === "no_se_factura"
            ? null
            : newPedido.Nro_Factura?.trim() || null,
        Estado_Pago: newPedido.Estado_Pago,
        productos: newPedido.productos,
      };

      const res = await fetch(`${API_URL}/pedidos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al crear pedido");
      }

      const idPedidoCreado =
        data.pedido?.id_pedido || data.pedido?.Id_Pedido || data.id_pedido;

      if (
        idPedidoCreado &&
        estadoFacturacionFinal !== "no_se_factura" &&
        (newPedido.Nro_Factura || newPedido.Pdf_Factura_File)
      ) {
        await subirFacturaPedido(idPedidoCreado, {
          estadoFacturacion: estadoFacturacionFinal,
          nroFactura: newPedido.Nro_Factura?.trim() || "",
          archivoPdf: newPedido.Pdf_Factura_File,
        });
      }

      setMensajeExito("Pedido generado correctamente.");
      setShowAddModal(false);
      setMensajeErrorAddModal("");
      setMensajeExitoAddModal("");
      await cargarPedidos();
    } catch (error) {
      setMensajeErrorAddModal(error.message);
      scrollToTopAddModal();
    }
  };

  const handleView = async (pedido) => {
    const copia = clonarPedido(pedido);

    setSelectedPedido(copia);
    setPedidoOriginal(clonarPedido(pedido));
    setIsEditingPedido(false);
    setProductosDisponiblesEdicion([]);
    setProductoEdicionSeleccionado("");
    setMensajeErrorModal("");
    setMensajeExitoModal("");
    setShowViewModal(true);

    try {
      const res = await fetch(`${API_URL}/pedidos/${pedido.id_pedido}`);
      if (res.ok) {
        const datosCompletos = await res.json();
        setSelectedPedido((prev) =>
          prev && Number(prev.id_pedido) === Number(pedido.id_pedido)
            ? { ...prev, ...datosCompletos }
            : prev
        );
      }
    } catch (err) {
      console.error("Error al obtener los detalles del pedido:", err);
    }
  };

  const abrirEdicionPedido = async () => {
    setMensajeErrorModal("");
    setMensajeExitoModal("");
    setIsEditingPedido(true);
    await cargarProductosDisponiblesEdicion(selectedPedido);
  };

  const agregarProductoAlPedido = async () => {
    if (!productoEdicionSeleccionado || !selectedPedido) return;

    try {
      setMensajeErrorModal("");

      const producto = productosDisponiblesEdicion.find(
        (p) => Number(p.id_producto) === Number(productoEdicionSeleccionado)
      );

      if (!producto) return;

      const totalAnterior = Number(selectedPedido.precio_total || 0);
      const productosActualizados = [...selectedPedido.productos, producto];
      let totalActualizado = calcularTotalPedido(productosActualizados);
      if (selectedPedido.estado_facturacion === "se_factura" || selectedPedido.estado_facturacion === "sin_factura") {
        totalActualizado = totalActualizado * 1.21;
      }

      const estabaPagado = selectedPedido.estado_pago === "pagado";
      const nuevoEstadoPago = estabaPagado
        ? "parcial"
        : selectedPedido.estado_pago;

      const nuevoMontoAdeudado = estabaPagado
        ? Math.max(totalActualizado - totalAnterior, 0)
        : selectedPedido.estado_pago === "pendiente"
          ? totalActualizado
          : selectedPedido.monto_adeudado;

      const pedidoActualizado = {
        ...selectedPedido,
        productos: productosActualizados,
        precio_total: totalActualizado,
        estado_pago: nuevoEstadoPago,
        monto_adeudado: nuevoMontoAdeudado,
      };

      setSelectedPedido(pedidoActualizado);
      setProductoEdicionSeleccionado("");
      await cargarProductosDisponiblesEdicion(pedidoActualizado);

      setMensajeExitoModal(
        estabaPagado
          ? "Producto agregado. Como el pedido estaba pagado y el total cambió, el estado de pago pasó a parcial."
          : "Producto agregado al pedido."
      );
    } catch (error) {
      setMensajeErrorModal(error.message);
    }
  };

  const quitarProductoDelPedido = async (idProducto) => {
    if (!selectedPedido) return;

    if (selectedPedido.productos.length <= 1) {
      setMensajeErrorModal("El pedido debe tener al menos un producto.");
      return;
    }

    const productosActualizados = selectedPedido.productos.filter(
      (producto) => Number(producto.id_producto) !== Number(idProducto)
    );

    let totalActualizado = calcularTotalPedido(productosActualizados);
    if (selectedPedido.estado_facturacion === "se_factura" || selectedPedido.estado_facturacion === "sin_factura") {
      totalActualizado = totalActualizado * 1.21;
    }

    const pedidoActualizado = {
      ...selectedPedido,
      productos: productosActualizados,
      precio_total: totalActualizado,
      monto_adeudado:
        selectedPedido.estado_pago === "pagado" ? 0 : totalActualizado,
    };

    setSelectedPedido(pedidoActualizado);
    await cargarProductosDisponiblesEdicion(pedidoActualizado);

    setMensajeErrorModal("");
    setMensajeExitoModal("Producto quitado del pedido.");
  };

  const guardarCambiosPedido = async () => {
    if (!selectedPedido) return;

    if (selectedPedido.productos.length === 0) {
      setMensajeErrorModal("El pedido debe tener al menos un producto.");
      scrollToTopDetailModal();
      return;
    }

    try {
      setMensajeErrorModal("");

      const estadoFacturacionFinal =
        selectedPedido.estado_facturacion === "no_se_factura"
          ? "no_se_factura"
          : selectedPedido.nro_factura && selectedPedido.nro_factura.trim()
            ? "se_factura"
            : "sin_factura";

      let totalActualizado = calcularTotalPedido(selectedPedido.productos);
      if (estadoFacturacionFinal === "se_factura" || estadoFacturacionFinal === "sin_factura") {
        totalActualizado = totalActualizado * 1.21;
      }

      const montoAdeudadoActualizado =
        selectedPedido.estado_pago === "pagado"
          ? 0
          : selectedPedido.estado_pago === "parcial" &&
              selectedPedido.monto_adeudado !== null &&
              selectedPedido.monto_adeudado !== undefined
            ? selectedPedido.monto_adeudado
            : totalActualizado;

      const pedidoActualizado = {
        ...selectedPedido,
        estado_facturacion: estadoFacturacionFinal,
        precio_total: totalActualizado,
        monto_adeudado: montoAdeudadoActualizado,
        nro_factura:
          estadoFacturacionFinal === "no_se_factura"
            ? null
            : selectedPedido.nro_factura?.trim() || null,
        pdf_factura_url:
          estadoFacturacionFinal === "no_se_factura"
            ? null
            : selectedPedido.pdf_factura_url || null,
        pdf_factura_nombre:
          estadoFacturacionFinal === "no_se_factura"
            ? null
            : selectedPedido.pdf_factura_nombre || null,
      };

      const body = {
        Vencimiento: pedidoActualizado.vencimiento,
        Observaciones: pedidoActualizado.observaciones || null,
        Estado_Pago: pedidoActualizado.estado_pago,
        Estado_Facturacion: estadoFacturacionFinal,
        Nro_Factura: pedidoActualizado.nro_factura,
        Monto_Adeudado: pedidoActualizado.monto_adeudado,
        productos: pedidoActualizado.productos.map(
          (producto) => producto.id_producto
        ),
      };

      const res = await fetch(`${API_URL}/pedidos/${selectedPedido.id_pedido}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al actualizar pedido");
      }

      if (estadoFacturacionFinal === "no_se_factura") {
        pedidoActualizado.pdf_factura_url = null;
        pedidoActualizado.pdf_factura_nombre = null;
      } else if (selectedPedido.eliminar_pdf_factura) {
        await eliminarPdfFacturaBackend(selectedPedido.id_pedido);
        pedidoActualizado.pdf_factura_url = null;
        pedidoActualizado.pdf_factura_nombre = null;
      } else if (selectedPedido.pdf_factura_file || selectedPedido.nro_factura) {
        await subirFacturaPedido(selectedPedido.id_pedido, {
          estadoFacturacion: estadoFacturacionFinal,
          nroFactura: selectedPedido.nro_factura?.trim() || "",
          archivoPdf: selectedPedido.pdf_factura_file || null,
        });
      }

      setSelectedPedido(pedidoActualizado);
      setPedidoOriginal(clonarPedido(pedidoActualizado));
      setIsEditingPedido(false);
      setProductosDisponiblesEdicion([]);
      setProductoEdicionSeleccionado("");
      setMensajeErrorModal("");
      setMensajeExitoModal("Pedido actualizado correctamente.");

      await cargarPedidos();
    } catch (error) {
      setMensajeErrorModal(error.message);
    }
  };

  const handleEliminarPedido = async () => {
    if (!selectedPedido) return;

    try {
      setMensajeErrorModal("");
      const res = await fetch(`${API_URL}/pedidos/${selectedPedido.id_pedido}`, {
        method: "DELETE"
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al eliminar pedido");
      }

      setShowConfirmDeleteModal(false);
      setShowViewModal(false);
      setMensajeExito("Pedido eliminado correctamente.");
      
      await cargarPedidos();
    } catch (error) {
      setMensajeErrorModal(error.message);
      setShowConfirmDeleteModal(false);
    }
  };

  const cancelarEdicionPedido = () => {
    setSelectedPedido(
      pedidoOriginal ? clonarPedido(pedidoOriginal) : selectedPedido
    );
    setIsEditingPedido(false);
    setMensajeErrorModal("");
    setMensajeExitoModal("");
    setProductosDisponiblesEdicion([]);
    setProductoEdicionSeleccionado("");
  };

  const cerrarModalDetalle = () => {
    setShowViewModal(false);
    setIsEditingPedido(false);
    setMensajeErrorModal("");
    setMensajeExitoModal("");
  };

  const descargarFactura = async (pedido) => {
    if (!pedido?.pdf_factura_url) return;

    try {
      const baseOrigin = API_URL.replace(/\/api\/?$/, "");
      const url = pedido.pdf_factura_url.startsWith("http")
        ? pedido.pdf_factura_url
        : `${baseOrigin}${pedido.pdf_factura_url}`;

      const resp = await fetch(url);
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || errData.mensaje || "No se pudo descargar la factura.");
      }

      const blob = await resp.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download =
        pedido.pdf_factura_nombre ||
        `factura_VENT-${String(pedido.id_pedido).padStart(3, "0")}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Error al descargar factura:", err);
      setMensajeErrorModal(err.message || "Error al descargar el PDF de la factura.");
    }
  };

  const descargarPdfPedido = (pedido) => {
    if (!pedido) return;

    const escapeHTML = (str) => String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

    const productosHTML = pedido.productos
      .map(
        (producto) => `
          <tr>
            <td>PROD-${String(producto.id_producto).padStart(3, "0")} - ${escapeHTML(getDescripcionProducto(producto))}</td>
            <td>${escapeHTML(producto.cantidad)}</td>
            <td>$${formatearPrecio(producto.precio)}</td>
            <td>$${formatearPrecio(getSubtotalProducto(producto))}</td>
          </tr>
        `
      )
      .join("");

    const ventana = window.open("", "_blank");

    if (!ventana) {
      setMensajeErrorModal("El navegador bloqueó la ventana emergente del PDF.");
      return;
    }

    ventana.document.write(`
      <html>
        <head>
          <title>Venta VENT-${String(pedido.id_pedido).padStart(3, "0")}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 32px; color: #111827; }
            h1 { margin-bottom: 4px; color: #7f1d1d; }
            p { margin: 4px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 24px; }
            th, td { border: 1px solid #d1d5db; padding: 10px; font-size: 13px; }
            th { background: #f3f4f6; text-align: left; }
            .total { margin-top: 20px; font-size: 18px; font-weight: bold; text-align: right; }
          </style>
        </head>
        <body>
          <h1>Venta VENT-${String(pedido.id_pedido).padStart(3, "0")}</h1>
          <p><strong>Cliente:</strong> ${escapeHTML(getNombreCliente(pedido))}</p>
          <p><strong>Fecha de generación:</strong> ${formatearFecha(pedido.fecha_generacion)}</p>
          <p><strong>Vencimiento:</strong> ${formatearFecha(pedido.vencimiento)}</p>
          <p><strong>Estado de pago:</strong> ${formatearEstado(pedido.estado_pago)}</p>
          <p><strong>Factura:</strong> ${escapeHTML(getEstadoFacturaInfo(pedido).label)}</p>

          <table>
            <thead>
              <tr>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Producto</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Cantidad</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Precio Unit.</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${productosHTML}
            </tbody>
          </table>

          <div class="total">Total: $${formatearPrecio(pedido.precio_total)}</div>
        </body>
      </html>
    `);

    ventana.document.close();
    ventana.focus();
    ventana.print();
  };

  const pedidosFiltrados = pedidos.filter(
    (p) => filterEstado === "todos" || p.estado_pago === filterEstado
  );

  return (
    <div className="space-y-6">
      {/* Header con Indicadores y Botones de Acción en la misma línea */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        {/* Indicadores de Pedidos (Pagos, Parciales, Impagos) compactos */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 px-3.5 py-2 flex items-center justify-between gap-3 min-w-[150px]">
            <div>
              <p className="text-xs font-semibold text-gray-500 whitespace-nowrap">
                Pedidos Pagos
              </p>
              <p className="text-lg font-extrabold text-green-600 leading-tight mt-0.5">
                {pedidos.filter((p) => p.estado_pago === "pagado").length}
              </p>
            </div>
            <div className="p-2 bg-green-50 text-green-600 rounded-lg flex items-center justify-center shrink-0">
              <DollarSign size={18} />
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 px-3.5 py-2 flex items-center justify-between gap-3 min-w-[150px]">
            <div>
              <p className="text-xs font-semibold text-gray-500 whitespace-nowrap">
                Parcialmente Pagos
              </p>
              <p className="text-lg font-extrabold text-amber-600 leading-tight mt-0.5">
                {pedidos.filter((p) => p.estado_pago === "parcial").length}
              </p>
            </div>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center shrink-0">
              <DollarSign size={18} />
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 px-3.5 py-2 flex items-center justify-between gap-3 min-w-[150px]">
            <div>
              <p className="text-xs font-semibold text-gray-500 whitespace-nowrap">
                Pedidos Impagos
              </p>
              <p className="text-lg font-extrabold text-red-600 leading-tight mt-0.5">
                {pedidos.filter((p) => p.estado_pago === "pendiente").length}
              </p>
            </div>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg flex items-center justify-center shrink-0">
              <DollarSign size={18} />
            </div>
          </div>
        </div>

        {/* Botones de Acción */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setTipoVista && setTipoVista("cliente")}
              className="flex items-center gap-2 px-3.5 py-2 rounded-md text-sm transition-colors bg-white text-red-700 shadow-sm font-semibold"
            >
              Clientes
            </button>
            <button
              onClick={() => setTipoVista && setTipoVista("proveedor")}
              className="flex items-center gap-2 px-3.5 py-2 rounded-md text-sm transition-colors text-gray-600 hover:text-gray-800"
            >
              Proveedores
            </button>
          </div>
          
          <button
            onClick={abrirModalAgregar}
            className="flex items-center gap-2 bg-red-700 text-white px-4 py-2 rounded-lg hover:bg-red-800 transition-colors text-sm font-semibold shadow-sm"
          >
            <Plus size={18} />
            Nuevo pedido
          </button>
        </div>
      </div>

      {mensajeError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {mensajeError}
        </div>
      )}

      {mensajeExito && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
          {mensajeExito}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm p-3.5 sm:p-4 border border-gray-200 space-y-4">
        {/* Filtros de fecha primero */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 items-start sm:items-center">
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-gray-400" />
            <span className="text-sm text-gray-600">Filtrar por fecha:</span>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label className="text-xs sm:text-sm text-gray-700 whitespace-nowrap">Desde:</label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="w-full sm:w-36 px-3 py-1.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700 text-sm bg-white"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label className="text-xs sm:text-sm text-gray-700 whitespace-nowrap">Hasta:</label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="w-full sm:w-36 px-3 py-1.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700 text-sm bg-white"
            />
          </div>
          {(fechaDesde || fechaHasta) && (
            <button
              type="button"
              onClick={() => {
                setFechaDesde("");
                setFechaHasta("");
              }}
              className="text-xs sm:text-sm text-blue-600 hover:text-blue-700 underline"
            >
              Limpiar fechas
            </button>
          )}
        </div>

        {/* Filtro de coincidencia y estado abajo */}
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-3.5 border-t border-gray-100">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              placeholder="Buscar por número de pedido o cliente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700 text-sm bg-white"
            />
          </div>
          <select
            value={filterEstado}
            onChange={(event) => setFilterEstado(event.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700 text-sm bg-white"
          >
            <option value="todos">Todos los estados de pago</option>
            <option value="pendiente">Pendiente</option>
            <option value="parcial">Pago parcial</option>
            <option value="pagado">Pagado</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full min-w-[650px] lg:min-w-0 text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  N° VENTA
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Cliente
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Fecha
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Pago
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Factura
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Total
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Monto Adeudado
                </th>
                <th className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-center text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Acciones</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {cargando ? (
                <tr>
                  <td colSpan="8" className="px-4 py-6 text-center text-gray-500 text-xs sm:text-sm">
                    Cargando pedidos...
                  </td>
                </tr>
              ) : pedidosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-4 py-10 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Package size={36} className="text-gray-300" />
                      <p className="text-gray-600 font-medium text-xs sm:text-sm">
                        No hay pedidos para mostrar
                      </p>
                      <p className="text-xs text-gray-400">
                        Probá modificar los filtros o agregá un nuevo pedido.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pedidosFiltrados.map((pedido) => {
                  const pagoInfo = getEstadoPagoInfo(pedido.estado_pago);
                  const facturaInfo = getEstadoFacturaInfo(pedido);

                  return (
                    <tr
                      key={pedido.id_pedido}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm text-gray-800 font-bold">
                        VENT-{String(pedido.id_pedido).padStart(3, "0")}
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 text-xs sm:text-sm text-gray-800 font-medium">
                        {getNombreCliente(pedido)}
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm text-gray-600">
                        {formatearFecha(pedido.fecha_generacion)}
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold ${pagoInfo.color}`}
                        >
                          {pagoInfo.label}
                        </span>
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold ${facturaInfo.color}`}
                        >
                          {facturaInfo.label}
                        </span>
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm text-gray-800 font-semibold">
                        ${formatearPrecio(pedido.precio_total)}
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-xs sm:text-sm font-semibold">
                        <span className={Number(pedido.monto_adeudado) > 0 ? "text-red-700 font-bold" : "text-green-700 font-bold"}>
                          ${formatearPrecio(pedido.monto_adeudado ?? 0)}
                        </span>
                      </td>

                      <td className="px-2.5 py-2 sm:px-3 sm:py-2.5 whitespace-nowrap text-center text-xs sm:text-sm">
                        <div className="flex items-center justify-center">
                          <button
                            onClick={() => handleView(pedido)}
                            className="p-1.5 hover:bg-blue-50 rounded-lg transition-colors text-blue-600"
                            title="Ver detalles"
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-200 text-left">
            <div className="p-5 sm:p-6 border-b border-gray-200 bg-gray-50/80 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-800">
                  Agregar Nuevo Pedido
                </h3>

                <p className="text-xs text-gray-500 mt-0.5 font-medium">
                  Seleccioná un cliente y los productos ya cargados para ese cliente.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowAddModal(false);
                  setMensajeErrorAddModal("");
                  setMensajeExitoAddModal("");
                }}
                className="p-2 hover:bg-gray-200 rounded-full text-gray-500 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreatePedido} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div ref={addModalScrollRef} className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-left">
                {mensajeErrorAddModal && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between">
                    <span>⚠️ {mensajeErrorAddModal}</span>
                    <button type="button" onClick={() => setMensajeErrorAddModal("")}>
                      <X size={16} />
                    </button>
                  </div>
                )}

                {mensajeExitoAddModal && (
                  <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between">
                    <span>✓ {mensajeExitoAddModal}</span>
                    <button type="button" onClick={() => setMensajeExitoAddModal("")}>
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                      Cliente <span className="text-red-600 font-bold">*</span>
                    </label>

                    <select
                      value={newPedido.Id_Cliente}
                      onChange={(e) => {
                        handleSeleccionarCliente(e.target.value);
                        if (fieldErrorsAdd.Id_Cliente) setFieldErrorsAdd(prev => ({ ...prev, Id_Cliente: null }));
                      }}
                      className={`w-full px-4 py-2.5 border ${fieldErrorsAdd.Id_Cliente ? 'border-red-500 bg-red-50/30' : 'border-gray-300 bg-white'} rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700 transition-all`}
                    >
                      <option value="">Seleccionar...</option>

                      {clientes
                        .filter(
                          (cliente) =>
                            String(cliente.estado || cliente.Estado || "activo").toLowerCase() !== "bloqueado"
                        )
                        .map((cliente) => {
                        const nombre = (cliente.nombre || cliente.Nombre || "").trim();
                        const apellido = (cliente.apellido || cliente.Apellido || "").trim();
                        const contacto = `${nombre} ${apellido}`.trim();
                        const razonSocial = (cliente.razon_social || cliente.Razon_Social || "").trim();
                        const label = contacto || razonSocial || `Cliente #${cliente.id_cliente}`;
                        
                        return (
                          <option key={cliente.id_cliente} value={cliente.id_cliente}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                    {fieldErrorsAdd.Id_Cliente && (
                      <p className="text-xs text-red-600 font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle size={13} className="shrink-0" />
                        {fieldErrorsAdd.Id_Cliente}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                      Fecha de generación
                    </label>

                    <input
                      type="date"
                      value={newPedido.Fecha_Generacion}
                      onChange={(e) => handleCambiarFechaGeneracion(e.target.value)}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                      Vencimiento
                    </label>

                    <input
                      type="date"
                      value={newPedido.Vencimiento}
                      onChange={(e) =>
                        setNewPedido({
                          ...newPedido,
                          Vencimiento: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Estado de Facturación
                  </label>

                  <select
                    value={newPedido.Estado_Facturacion === "no_se_factura" ? "no_se_factura" : "sin_factura"}
                    onChange={(e) =>
                      actualizarFacturacionNuevoPedido(e.target.value)
                    }
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700 transition-all"
                  >
                    <option value="no_se_factura">No se factura</option>
                    <option value="sin_factura">Se factura</option>
                  </select>
                </div>

                {newPedido.Estado_Facturacion !== "no_se_factura" && (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <FileText size={18} className="text-blue-600" />

                      <h4 className="text-sm font-bold text-gray-800">
                        Información de factura
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                          Número de Factura <span className="text-gray-400 font-normal">(Opcional)</span>
                        </label>

                        <input
                          type="text"
                          value={newPedido.Nro_Factura}
                          onChange={(e) =>
                            setNewPedido({
                              ...newPedido,
                              Nro_Factura: e.target.value,
                            })
                          }
                          placeholder=""
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                        />

                        <p className="text-xs mt-1 text-gray-500 font-medium">
                          {newPedido.Nro_Factura.trim()
                            ? "✅ El pedido se guardará como 'Facturado'."
                            : "ℹ️ Si lo dejás vacío, el pedido quedará 'Pendiente de facturación'."}
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                          PDF de Factura <span className="text-gray-400 font-normal">(Opcional)</span>
                        </label>

                        <input
                          type="file"
                          accept="application/pdf"
                          onChange={(e) =>
                            handleArchivoFacturaNuevo(e.target.files?.[0])
                          }
                          className="w-full px-4 py-2 border border-gray-300 rounded-xl text-xs bg-white text-gray-700"
                        />

                        {newPedido.Pdf_Factura_Nombre ? (
                          <p className="text-xs text-blue-700 mt-1 font-medium">
                            Archivo cargado: {newPedido.Pdf_Factura_Nombre}
                          </p>
                        ) : (
                          <p className="text-xs text-gray-500 mt-1">
                            No hay archivo cargado.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                    Observaciones
                  </label>

                  <textarea
                    value={newPedido.Observaciones}
                    onChange={(e) =>
                      setNewPedido({
                        ...newPedido,
                        Observaciones: e.target.value,
                      })
                    }
                    rows="2"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700 transition-all resize-none"
                    placeholder="Observaciones del pedido..."
                  />
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <Package size={18} className="text-red-700" />

                      <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Productos disponibles del cliente
                      </span>
                    </div>
                  </div>

                  {newPedido.Id_Cliente ? (
                    productosDisponibles.length > 0 ? (
                      <div className="divide-y divide-gray-200 max-h-52 overflow-y-auto bg-white">
                        {productosDisponibles.map((producto) => {
                          const seleccionado = newPedido.productos.includes(
                            producto.id_producto
                          );

                          return (
                            <label
                              key={producto.id_producto}
                              className={`flex items-start gap-3 p-3.5 cursor-pointer transition-colors ${
                                seleccionado ? "bg-red-50/60" : "hover:bg-gray-50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={seleccionado}
                                onChange={() => toggleProducto(producto.id_producto)}
                                className="mt-1 accent-red-700"
                              />

                              <div className="flex-1">
                                <p className="text-sm font-bold text-gray-800">
                                  PR-{String(producto.id_producto).padStart(3, "0")} -{" "}
                                  {getDescripcionProducto(producto)}
                                </p>

                                <p className="text-xs text-gray-500 mt-0.5">
                                  Cantidad: <span className="font-semibold text-gray-700">{producto.cantidad}</span> | Precio Unit.: <span className="font-semibold text-gray-700">${formatearPrecio(producto.precio)}</span> | Subtotal: <span className="font-bold text-gray-800">${formatearPrecio(getSubtotalProducto(producto))}</span>
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 text-center text-gray-500 text-sm">
                        No hay productos disponibles para este cliente.
                      </div>
                    )
                  ) : (
                    <div className="p-4 text-center text-gray-500 text-sm">
                      Primero seleccioná un cliente.
                    </div>
                  )}
                </div>

                <div className="bg-green-50/70 border border-green-200 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-green-800 uppercase tracking-wider">Precio Total:</span>

                    <div className="flex items-center gap-1">
                      <DollarSign size={20} className="text-green-700" />

                      <span className="text-2xl font-black text-green-800">
                        {formatearPrecio(calcularTotalNuevoPedido())}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 sm:p-4 bg-gray-50 border-t border-gray-200 flex justify-end items-center gap-3 shrink-0 rounded-b-2xl">
                <button
                  type="submit"
                  disabled={newPedido.productos.length === 0}
                  className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all ${
                    newPedido.productos.length > 0
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "bg-gray-200 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  {newPedido.productos.length > 0
                    ? `Generar Pedido (${newPedido.productos.length})`
                    : "Seleccioná productos"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showViewModal && selectedPedido && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-200 text-left">
            <div className="p-5 sm:p-6 border-b border-gray-200 bg-gray-50/80 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-800">
                  Detalle de Venta - VENT-
                  {String(selectedPedido.id_pedido).padStart(3, "0")}
                </h3>

                <p className="text-xs text-gray-500 mt-0.5 font-medium">
                  Información general, productos incluidos y facturación.
                </p>
              </div>

              <button
                onClick={cerrarModalDetalle}
                className="p-2 hover:bg-gray-200 rounded-full text-gray-500 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div ref={detailModalScrollRef} className="p-5 sm:p-6 overflow-y-auto flex-1 bg-white space-y-6 text-left">
              {mensajeErrorModal && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium">
                  {mensajeErrorModal}
                </div>
              )}

              {mensajeExitoModal && (
                <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm font-medium">
                  {mensajeExitoModal}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">Cliente</p>

                  <p className="text-base text-gray-800 font-semibold">
                    {getNombreCliente(selectedPedido)}
                  </p>
                  {selectedPedido.saldo_cliente !== undefined && (
                    <p className={`text-xs mt-1 font-bold flex items-center flex-wrap gap-1 ${
                      Number(selectedPedido.saldo_cliente) > 0 ? "text-green-600" :
                      Number(selectedPedido.saldo_cliente) < 0 ? "text-red-600" :
                      "text-gray-500"
                    }`}>
                      Saldo: {Number(selectedPedido.saldo_cliente) === 0 ? "$0,00" : (
                        `${Number(selectedPedido.saldo_cliente) > 0 ? "" : "-"}$${formatearPrecio(Math.abs(selectedPedido.saldo_cliente))}`
                      )}
                      <span className={`text-[9px] uppercase px-1 py-0.5 rounded ${
                        Number(selectedPedido.saldo_cliente) > 0 ? "bg-green-100 text-green-800" :
                        Number(selectedPedido.saldo_cliente) < 0 ? "bg-red-100 text-red-800" : ""
                      }`}>
                        {Number(selectedPedido.saldo_cliente) === 0 ? "" :
                         Number(selectedPedido.saldo_cliente) > 0 ? "A FAVOR" : "EN CONTRA"}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">Fecha de Generación</p>

                  <p className="text-base text-gray-800 font-medium">
                    {formatearFecha(selectedPedido.fecha_generacion)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">Vencimiento</p>

                  <p className="text-base text-gray-800 font-medium">
                    {formatearFecha(selectedPedido.vencimiento)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">Precio Total</p>

                  <p className="text-lg text-green-700 font-bold">
                    ${formatearPrecio(selectedPedido.precio_total)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">Monto Adeudado</p>

                  <p className={`text-lg font-bold ${
                    Number(selectedPedido.monto_adeudado) > 0 ? "text-red-700" : "text-green-700"
                  }`}>
                    ${formatearPrecio(selectedPedido.monto_adeudado ?? 0)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">Estado de Pago</p>

                  {isEditingPedido ? (
                    <select
                      disabled
                      value={selectedPedido.estado_pago}
                      onChange={(e) =>
                        setSelectedPedido({
                          ...selectedPedido,
                          estado_pago: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-gray-100 cursor-not-allowed"
                    >
                      {ESTADOS_PAGO.map((estado) => (
                        <option key={estado} value={estado}>
                          {formatearEstado(estado)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-bold ${
                        getEstadoPagoInfo(selectedPedido.estado_pago).color
                      }`}
                    >
                      {getEstadoPagoInfo(selectedPedido.estado_pago).label}
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">Facturación</p>

                  {isEditingPedido ? (
                    <select
                      disabled
                      value={selectedPedido.estado_facturacion}
                      onChange={(e) =>
                        actualizarFacturacionPedidoSeleccionado(e.target.value)
                      }
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-gray-100 cursor-not-allowed"
                    >
                      {ESTADOS_FACTURACION.map((estado) => (
                        <option key={estado} value={estado}>
                          {formatearEstado(estado)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-bold ${
                        getEstadoFacturaInfo(selectedPedido).color
                      }`}
                    >
                      {getEstadoFacturaInfo(selectedPedido).label}
                    </span>
                  )}
                </div>
              </div>

              {selectedPedido.estado_facturacion !== "no_se_factura" && (
                <div className="border border-gray-200 rounded-xl p-4 space-y-4 bg-gray-50/50">
                  <div className="flex items-center gap-2">
                    <FileText size={18} className="text-blue-600" />

                    <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Información de factura
                    </h4>
                  </div>

                  {isEditingPedido ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                          Número de Factura <span className="text-gray-400 font-normal">(Opcional)</span>
                        </label>

                        <input
                          type="text"
                          value={selectedPedido.nro_factura || ""}
                          onChange={(e) =>
                            setSelectedPedido({
                              ...selectedPedido,
                              nro_factura: e.target.value,
                            })
                          }
                          placeholder=""
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                        />

                        <p className="text-xs mt-1 text-gray-500 font-medium">
                          {selectedPedido.nro_factura?.trim()
                            ? "✅ Al guardar con número de factura, el estado pasará automáticamente a 'Facturado'."
                            : "ℹ️ Si no ingresás número, el pedido permanecerá como 'Pendiente de facturación'."}
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                          PDF de Factura <span className="text-gray-400 font-normal">(Opcional)</span>
                        </label>

                        <input
                          type="file"
                          accept="application/pdf"
                          onChange={(e) =>
                            handleArchivoFacturaSeleccionado(e.target.files?.[0])
                          }
                          className="w-full px-4 py-2 border border-gray-300 rounded-xl text-xs bg-white text-gray-700"
                        />

                        {selectedPedido.pdf_factura_nombre ? (
                          <div className="mt-2 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
                            <p className="text-xs text-gray-600">
                              Archivo actual: {selectedPedido.pdf_factura_nombre}
                            </p>

                            <button
                              type="button"
                              onClick={eliminarPdfFacturaPedido}
                              className="inline-flex items-center justify-center gap-2 px-3 py-1.5 border border-red-300 text-red-600 rounded-xl hover:bg-red-50 transition-colors text-xs font-semibold"
                            >
                              <Trash2 size={14} />
                              Eliminar PDF
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-500 mt-2">
                            No hay PDF cargado.
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4">
                      <p className="text-sm text-blue-900">
                        <strong>Número de factura:</strong>{" "}
                        {selectedPedido.nro_factura || "Sin número cargado"}
                      </p>

                      <button
                        onClick={() => descargarFactura(selectedPedido)}
                        disabled={!selectedPedido.pdf_factura_url}
                        className={`mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl transition-colors text-sm font-semibold ${
                          selectedPedido.pdf_factura_url
                            ? "bg-blue-600 text-white hover:bg-blue-700 shadow-sm"
                            : "bg-gray-200 text-gray-400 cursor-not-allowed"
                        }`}
                      >
                        <Download size={16} />
                        Descargar factura PDF
                      </button>

                      {!selectedPedido.pdf_factura_url && (
                        <p className="text-xs text-gray-500 mt-2">
                          No hay PDF de factura cargado.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Productos del pedido
                    </h4>
                  </div>

                  <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full font-bold">
                    {selectedPedido.productos?.length || 0} producto(s)
                  </span>
                </div>

                {isEditingPedido && selectedPedido.productos?.some(p => (p.estado || "").toLowerCase() === 'enviado') ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
                    <p className="text-sm text-amber-800 font-medium">
                      <strong>Atención:</strong> Este pedido contiene productos enviados. No podés agregar nuevos productos.
                    </p>
                  </div>
                ) : isEditingPedido && (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-4">
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
                      Agregar producto disponible del cliente
                    </label>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <select
                        value={productoEdicionSeleccionado}
                        onChange={(e) =>
                          setProductoEdicionSeleccionado(e.target.value)
                        }
                        className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                      >
                        <option value="">Seleccionar...</option>

                        {productosDisponiblesEdicion.map((producto) => (
                          <option
                            key={producto.id_producto}
                            value={producto.id_producto}
                          >
                            PROD-{String(producto.id_producto).padStart(3, "0")} -{" "}
                            {getDescripcionProducto(producto)} - $
                            {formatearPrecio(getSubtotalProducto(producto))}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={agregarProductoAlPedido}
                        disabled={!productoEdicionSeleccionado}
                        className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all ${
                          productoEdicionSeleccionado
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "bg-gray-200 text-gray-400 cursor-not-allowed"
                        }`}
                      >
                        Agregar
                      </button>
                    </div>

                    {productosDisponiblesEdicion.length === 0 && (
                      <p className="text-xs text-gray-500 mt-2">
                        No hay productos disponibles para agregar a este pedido.
                      </p>
                    )}
                  </div>
                )}

                <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-gray-50 text-gray-600 uppercase text-[11px] font-bold tracking-wider border-b border-gray-200">
                      <tr>
                        <th className="p-3.5">Producto</th>
                        <th className="p-3.5">Cantidad</th>
                        <th className="p-3.5">Precio Unit.</th>
                        <th className="p-3.5 text-right">Subtotal</th>
                        {isEditingPedido && (
                          <th className="p-3.5 text-right">Acción</th>
                        )}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-200 bg-white text-sm">
                      {selectedPedido.productos?.map((producto) => (
                        <tr key={producto.id_producto} className="hover:bg-gray-50 transition-colors">
                          <td className="p-3.5 font-bold text-gray-800">
                            PR-{String(producto.id_producto).padStart(3, "0")} -{" "}
                            {getDescripcionProducto(producto)}
                          </td>

                          <td className="p-3.5 text-gray-700 font-semibold">
                            {producto.cantidad}
                          </td>

                          <td className="p-3.5 text-gray-700 font-medium">
                            ${formatearPrecio(producto.precio)}
                          </td>

                          <td className="p-3.5 text-right font-bold text-gray-900">
                            ${formatearPrecio(getSubtotalProducto(producto))}
                          </td>

                          {isEditingPedido && (
                            <td className="p-3.5 text-right">
                              <button
                                onClick={() =>
                                  quitarProductoDelPedido(producto.id_producto)
                                }
                                className="p-2 hover:bg-red-50 rounded-lg transition-colors text-red-600"
                                title="Quitar del pedido"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">
                  Historial de Pagos del Pedido
                </h4>

                {selectedPedido.pagos && selectedPedido.pagos.length > 0 ? (
                  <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                    <table className="w-full bg-white text-left border-collapse">
                      <thead className="bg-gray-50 text-gray-600 uppercase text-[11px] font-bold tracking-wider border-b border-gray-200">
                        <tr>
                          <th className="p-3.5">Fecha</th>
                          <th className="p-3.5">Medio de Pago</th>
                          <th className="p-3.5 text-right">Monto Anterior</th>
                          <th className="p-3.5 text-right">Monto Abonado</th>
                          <th className="p-3.5 text-right">Monto Restante</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-gray-200 text-sm">
                        {(() => {
                          let balanceAcumulado = Number(selectedPedido.precio_total);
                          return selectedPedido.pagos.map((pago, idx) => {
                            const montoAnterior = balanceAcumulado;
                            balanceAcumulado -= Number(pago.monto_usado);
                            const montoRestante = balanceAcumulado;
                            return (
                              <tr key={pago.id_pago_pedido || idx} className="hover:bg-gray-50 transition-colors">
                                <td className="p-3.5 font-medium text-gray-800">
                                  {formatearFecha(pago.fecha_pago)}
                                </td>
                                <td className="p-3.5 text-gray-700 capitalize font-medium">
                                  {pago.medio_pago || "Efectivo"}
                                </td>
                                <td className="p-3.5 text-right text-gray-600">
                                  ${formatearPrecio(montoAnterior)}
                                </td>
                                <td className="p-3.5 text-right text-green-600 font-bold">
                                  ${formatearPrecio(pago.monto_usado)}
                                </td>
                                <td className="p-3.5 text-right text-gray-900 font-bold">
                                  ${formatearPrecio(Math.max(0, montoRestante))}
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center text-sm text-gray-500 font-medium">
                    No se registran abonos para este pedido.
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">Observaciones</p>

                {isEditingPedido ? (
                  <textarea
                    value={selectedPedido.observaciones || ""}
                    onChange={(e) =>
                      setSelectedPedido({
                        ...selectedPedido,
                        observaciones: e.target.value,
                      })
                    }
                    rows="3"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  />
                ) : (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <p className="text-sm text-gray-800">
                      {selectedPedido.observaciones || "Sin observaciones."}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-gray-50 border-t border-gray-200 flex justify-end items-center gap-3 shrink-0 rounded-b-2xl">
              {isEditingPedido ? (
                <>
                  <button
                    type="button"
                    onClick={guardarCambiosPedido}
                    className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-sm flex items-center justify-center gap-2"
                  >
                    Guardar Cambios
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowConfirmDeleteModal(true)}
                    className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-sm font-bold hover:bg-red-700 transition-all shadow-sm flex items-center justify-center gap-2"
                  >
                    <Trash2 size={16} />
                    Eliminar
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => descargarPdfPedido(selectedPedido)}
                    className="px-4 py-2.5 border border-blue-600 text-blue-600 rounded-xl text-sm font-semibold hover:bg-blue-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Download size={16} />
                    Descargar PDF
                  </button>

                  <button
                    type="button"
                    onClick={abrirEdicionPedido}
                    className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-sm flex items-center justify-center gap-2"
                  >
                    <Edit size={16} />
                    Editar pedido
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Eliminación */}
      {showConfirmDeleteModal && selectedPedido && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 text-left border border-gray-100 animate-in zoom-in-95 duration-200 relative">
            <button
              type="button"
              onClick={() => setShowConfirmDeleteModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-xl hover:bg-gray-100 transition-colors"
              title="Cerrar"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-gray-800 mb-2 border-b pb-2 border-gray-100">
              Confirmar Eliminación
            </h3>
            <p className="text-gray-600 text-sm mb-6">
              ¿Está seguro que desea eliminar este pedido? Esta acción no se puede deshacer. Los productos asociados quedarán libres y el saldo adeudado del cliente se revertirá si corresponde.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleEliminarPedido}
                className="w-full sm:w-auto px-5 py-2.5 bg-red-600 text-white rounded-xl text-sm font-bold hover:bg-red-700 transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <Trash2 size={16} />
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}