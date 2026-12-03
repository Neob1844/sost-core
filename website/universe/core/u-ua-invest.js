// Universal Assets — Investment section (universal-assets.html #invest).
// Everything here is a HYPOTHETICAL teaching model: fictional assets, fictional figures, illustrative tax rates.
// No node, no key, no network call. Rates are editable; nothing here is financial, tax or legal advice.
(function () {
  'use strict';
  var V = window.SOSTU && window.SOSTU.v17p; if (!V) return;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (en, es) { return V.t(en, es); };
  var E = function (s) { return V.esc(String(s)); };
  var lang = function () { return T('en', 'es'); };
  var adv = function () { return document.body.dataset.uamode === 'adv'; };

  // ---------- right types ----------
  var RT = {
    div:  ['Profit share / dividend', 'Participación en beneficios / dividendo', 'Holders share the profit left after costs and corporate tax, as far as it is distributed.', 'Los titulares se reparten el beneficio que queda tras gastos e Impuesto sobre Sociedades, en la medida en que se distribuya.'],
    rev:  ['Revenue share', 'Participación en ingresos', 'Holders receive a fixed percentage of the revenue, paid before profit is known; costs are the operator’s problem.', 'Los titulares reciben un porcentaje fijo de los ingresos, pagado antes de conocer el beneficio; los gastos son asunto del operador.'],
    roy:  ['Royalty', 'Royalty (regalía)', 'Holders receive a percentage of the gross sales of a product (here, a mine’s metal sales), whatever the operator’s costs.', 'Los titulares reciben un porcentaje de las ventas brutas de un producto (aquí, el metal de una mina), sean cuales sean los costes del operador.'],
    debt: ['Debt / bond', 'Deuda / bono', 'Holders lent money: they receive a fixed interest (coupon) and the principal back at maturity, if the issuer can pay.', 'Los titulares prestaron dinero: reciben un interés fijo (cupón) y el principal al vencimiento, si el emisor puede pagar.'],
    rcpt: ['Custody receipt (asset-backed)', 'Certificado de custodia (respaldado)', 'Each unit is a claim on a quantity held by a custodian. No income: the return is only the price change, minus the storage fee.', 'Cada unidad es un derecho sobre una cantidad guardada por un custodio. Sin rendimientos: la rentabilidad es solo la variación del precio, menos la comisión de custodia.'],
    use:  ['Use right / prepaid service', 'Derecho de uso / servicio prepagado', 'Units are redeemed for a service or a resource. The benefit is the use (or a discount), not a cash payment.', 'Las unidades se canjean por un servicio o recurso. El beneficio es el uso (o un descuento), no un pago en dinero.']
  };

  // ---------- 26 hypothetical cases ----------
  // f: field values; x: sector texts [en, es]
  function P(o) { return o; }
  var CASES = [
    P({ id: 'S01', sym: 'GREEN', n: ['Solar park', 'Parque solar'], rt: 'div', u: 'unit', f: { val: 2000000, N: 1000000, price: 2, keep: 50, rev: 260000, opex: 40000, mnt: 25000, ins: 12000, intr: 30000, dep: 0, res: 10, pay: 100, rate: 0, freq: 4, g: -2, fee: 0, use: 0 },
      x: { model: ['A 2 MW plant sells electricity under a long-term purchase agreement (PPA) and at market price.', 'Una planta de 2 MW vende electricidad con un contrato de compra a largo plazo (PPA) y a precio de mercado.'],
        iss: ['Raises 1 M€ by selling half the units to build a second phase, keeping half of the economic rights.', 'Obtiene 1 M€ vendiendo la mitad de las unidades para construir una segunda fase, conservando la mitad de los derechos económicos.'],
        inv: ['Quarterly dividends from electricity sales; panels lose output each year, so the asset value slowly falls.', 'Dividendos trimestrales de la venta de electricidad; los paneles pierden rendimiento cada año, así que el valor del activo baja poco a poco.'],
        back: ['Land registry entry, grid-connection permit, PPA contract, inverter and meter IDs.', 'Inscripción registral del terreno, permiso de conexión a red, contrato PPA, identificadores de inversores y contadores.'],
        ver: ['Production can be cross-checked with the grid operator’s metering and the PPA invoices.', 'La producción se puede contrastar con las medidas del operador de red y las facturas del PPA.'],
        risk: ['Electricity price falls, curtailment, panel degradation, cloudy years, grid outages.', 'Caída del precio eléctrico, vertidos, degradación de paneles, años nublados, cortes de red.'] } }),
    P({ id: 'S02', sym: 'WINDX', n: ['Wind park', 'Parque eólico'], rt: 'rev', u: 'unit', f: { val: 5000000, N: 5000000, price: 1, keep: 60, rev: 720000, opex: 120000, mnt: 90000, ins: 30000, intr: 110000, dep: 0, res: 0, pay: 100, rate: 35, freq: 4, g: -2, fee: 0, use: 0 },
      x: { model: ['Turbines sell power; holders receive 35 % of gross electricity revenue every quarter.', 'Los aerogeneradores venden energía; los titulares reciben el 35 % de los ingresos brutos por electricidad cada trimestre.'],
        iss: ['Sells 40 % of the units for 2 M€; CAPPED_REISSUABLE lets it issue more units when new turbines are financed, up to the maximum.', 'Vende el 40 % de las unidades por 2 M€; CAPPED_REISSUABLE le permite emitir más unidades cuando financie nuevos aerogeneradores, hasta el máximo.'],
        inv: ['Paid on revenue, so a costly repair does not cut the payment; a windless year does.', 'Se cobra sobre ingresos, así que una reparación cara no reduce el pago; un año sin viento sí.'],
        back: ['Turbine serial numbers, land leases, generation licence, insurance policy.', 'Números de serie de los aerogeneradores, arrendamientos del terreno, licencia de generación, póliza de seguro.'],
        ver: ['Revenue is checkable against market-operator settlement statements.', 'Los ingresos se pueden comprobar con las liquidaciones del operador del mercado.'],
        risk: ['Low-wind years, gearbox failures, price caps, new issuance diluting existing holders.', 'Años de poco viento, averías de multiplicadora, topes de precio, nuevas emisiones que diluyen a los titulares.'] } }),
    P({ id: 'S03', sym: 'GOLDV', n: ['Gold reserve', 'Reserva de oro'], rt: 'rcpt', u: 'gram', f: { val: 12000000, N: 120000, price: 100, keep: 0, rev: 14400, opex: 6000, mnt: 0, ins: 4000, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0.12, use: 0 },
      x: { model: ['A custodian holds allocated bars in a vault; 1 unit = 1 g of gold. It earns a storage fee from holders.', 'Un custodio guarda lingotes asignados en una cámara; 1 unidad = 1 g de oro. Cobra una comisión de custodia a los titulares.'],
        iss: ['Receives the gold price for each unit it sells, but must buy and vault that gold first: it is not financing, it is a sale.', 'Recibe el precio del oro por cada unidad vendida, pero antes debe comprar y guardar ese oro: no es financiación, es una venta.'],
        inv: ['No income. Gains or losses come only from the gold price; the storage fee is a yearly cost.', 'Sin rendimientos. Las ganancias o pérdidas vienen solo del precio del oro; la custodia es un coste anual.'],
        back: ['Bar list with refiner, serial number, weight and fineness; independent vault audits; insurance.', 'Lista de lingotes con refinador, número de serie, peso y ley; auditorías independientes de la cámara; seguro.'],
        ver: ['Units in circulation (on-chain) vs. grams on the audited bar list: a proof of reserves, valid only with a proof of liabilities.', 'Unidades en circulación (en cadena) frente a gramos de la lista auditada: una prueba de reservas, válida solo junto con una prueba de pasivos.'],
        risk: ['Gold price falls, custodian fraud or insolvency, bars pledged twice.', 'Bajada del precio del oro, fraude o insolvencia del custodio, lingotes pignorados dos veces.'] } }),
    P({ id: 'S04', sym: 'TOWER', n: ['Office building', 'Edificio de oficinas'], rt: 'div', u: 'unit', f: { val: 25000000, N: 250000, price: 100, keep: 70, rev: 1500000, opex: 220000, mnt: 150000, ins: 40000, intr: 380000, dep: 0, res: 15, pay: 100, rate: 0, freq: 4, g: 1, fee: 0, use: 0 },
      x: { model: ['A company owns an office tower and lets the floors to tenants on multi-year leases.', 'Una sociedad posee una torre de oficinas y alquila las plantas a inquilinos con contratos plurianuales.'],
        iss: ['Raises 7.5 M€ selling 30 % of the units to repay part of its mortgage, keeping control.', 'Obtiene 7,5 M€ vendiendo el 30 % de las unidades para amortizar parte de su hipoteca, manteniendo el control.'],
        inv: ['Quarterly dividends from rents after the mortgage interest; value follows the office market.', 'Dividendos trimestrales de las rentas tras los intereses de la hipoteca; el valor sigue al mercado de oficinas.'],
        back: ['Land-registry certificate, cadastral reference, mortgage charges, lease contracts.', 'Nota simple del Registro de la Propiedad, referencia catastral, cargas hipotecarias, contratos de arrendamiento.'],
        ver: ['Rents reconcile with signed leases and bank receipts; charges must appear in the registry extract.', 'Las rentas se concilian con los contratos firmados y los cobros bancarios; las cargas deben constar en la nota registral.'],
        risk: ['Vacancy, tenant default, refinancing at higher rates, falling office demand.', 'Desocupación, impagos de inquilinos, refinanciación a tipos más altos, caída de la demanda de oficinas.'] } }),
    P({ id: 'S05', sym: 'VINO', n: ['Vineyard', 'Viñedo'], rt: 'div', u: 'unit', f: { val: 4000000, N: 400000, price: 10, keep: 60, rev: 900000, opex: 520000, mnt: 60000, ins: 25000, intr: 45000, dep: 0, res: 20, pay: 100, rate: 0, freq: 1, g: 0, fee: 0, use: 0 },
      x: { model: ['A winery grows grapes and sells bottled wine; one harvest a year, so one payment a year.', 'Una bodega cultiva uva y vende vino embotellado; una cosecha al año, así que un pago al año.'],
        iss: ['Raises 1.6 M€ for a new cellar; keeps 20 % of profit as a reserve for bad harvests.', 'Obtiene 1,6 M€ para una nueva bodega; guarda el 20 % del beneficio como reserva para malas cosechas.'],
        inv: ['Annual dividend that swings with the harvest; some issuers also pay part in bottles (a use right).', 'Dividendo anual que varía con la cosecha; algunos emisores pagan parte en botellas (un derecho de uso).'],
        back: ['Vineyard register entry, protected-origin membership, land titles, crop insurance.', 'Inscripción en el registro vitícola, pertenencia a la denominación de origen, títulos del terreno, seguro agrario.'],
        ver: ['Harvest declarations to the origin council and sales invoices.', 'Declaraciones de cosecha al consejo regulador y facturas de venta.'],
        risk: ['Hail, frost, drought, disease, unsold stock, wine price falls.', 'Granizo, heladas, sequía, enfermedades, stock sin vender, caída del precio del vino.'] } }),
    P({ id: 'S06', sym: 'CARBN', n: ['Forest carbon credits', 'Créditos de carbono forestal'], rt: 'rcpt', u: 'tCO2', f: { val: 24000000, N: 2000000, price: 12, keep: 20, rev: 0, opex: 0, mnt: 0, ins: 0, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0, use: 0 },
      x: { model: ['A reforestation project sells verified carbon credits; 1 unit mirrors 1 tonne of CO₂ certified by an external registry.', 'Un proyecto de reforestación vende créditos de carbono verificados; 1 unidad refleja 1 tonelada de CO₂ certificada por un registro externo.'],
        iss: ['Pre-sells future credits to pay for planting; revenue, not a loan.', 'Prevende créditos futuros para pagar la plantación; son ingresos, no un préstamo.'],
        inv: ['No income: the holder retires the credit to offset emissions or sells it; return = price change.', 'Sin rendimientos: el titular retira el crédito para compensar emisiones o lo vende; rentabilidad = variación del precio.'],
        back: ['Registry serial numbers, project methodology, satellite imagery of the forest.', 'Números de serie del registro, metodología del proyecto, imágenes satelitales del bosque.'],
        ver: ['Each on-chain unit must map to one registry serial, and that serial must be locked or retired there (no double counting).', 'Cada unidad en cadena debe corresponder a un número de serie del registro, bloqueado o retirado allí (sin doble cómputo).'],
        risk: ['Fire or disease reversing the storage, methodology downgrades, double counting, weak demand.', 'Incendio o plaga que revierte la captura, rebajas de metodología, doble cómputo, demanda débil.'] } }),
    P({ id: 'S07', sym: 'AQUA', n: ['Reservoir water rights', 'Derechos de agua de embalse'], rt: 'use', u: 'm³', f: { val: 300000, N: 750000, price: 0.4, keep: 30, rev: 0, opex: 0, mnt: 0, ins: 0, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0, use: 0.03 },
      x: { model: ['An irrigation community allocates yearly water volumes; 1 unit = 1 m³ of the season’s allocation.', 'Una comunidad de regantes asigna volúmenes anuales; 1 unidad = 1 m³ de la asignación de la campaña.'],
        iss: ['Sells allocations it will not use to farmers who need them, where water law allows transfers.', 'Vende asignaciones que no usará a agricultores que las necesitan, donde la ley de aguas permite cesiones.'],
        inv: ['Uses the water or leases it to another irrigator: the benefit is the use value (here 0.03 €/m³ a year).', 'Usa el agua o la cede a otro regante: el beneficio es el valor de uso (aquí 0,03 €/m³ al año).'],
        back: ['Water concession from the river authority, community statutes, meter readings.', 'Concesión de aguas del organismo de cuenca, estatutos de la comunidad, lecturas de contadores.'],
        ver: ['Meter readings and reservoir levels published by the river authority.', 'Lecturas de contadores y niveles del embalse publicados por el organismo de cuenca.'],
        risk: ['Drought cuts allocations, legal limits on transfers, unpaid community fees.', 'La sequía recorta asignaciones, límites legales a las cesiones, cuotas impagadas.'] } }),
    P({ id: 'S08', sym: 'PORTX', n: ['Port and container fleet', 'Puerto y flota de contenedores'], rt: 'div', u: 'unit', f: { val: 900000, N: 90000, price: 10, keep: 60, rev: 180000, opex: 60000, mnt: 15000, ins: 8000, intr: 7000, dep: 0, res: 0, pay: 100, rate: 0, freq: 4, g: -3, fee: 0, use: 0 },
      x: { model: ['A company owns 900 containers and leases them to shipping lines; 100 PORTX per container.', 'Una empresa tiene 900 contenedores y los alquila a navieras; 100 PORTX por contenedor.'],
        iss: ['Raises 360,000 € by selling 40 % of the units without selling the containers; keeps 60 % of the profit rights.', 'Obtiene 360.000 € vendiendo el 40 % de las unidades sin vender los contenedores; conserva el 60 % de los derechos sobre el beneficio.'],
        inv: ['Quarterly dividends from leasing; containers wear out, so their value falls a few % a year.', 'Dividendos trimestrales del alquiler; los contenedores se desgastan, así que su valor baja un pequeño % al año.'],
        back: ['Each container has an ISO 6346 owner code and serial number; lease contracts; fleet insurance.', 'Cada contenedor tiene un código de propietario y número de serie ISO 6346; contratos de alquiler; seguro de flota.'],
        ver: ['Container IDs can be published (Merkle list) and checked against lessee reports and depot gate records.', 'Los identificadores se pueden publicar (lista Merkle) y comprobar con los informes de los arrendatarios y los registros de entrada de depósito.'],
        risk: ['Freight crises leave containers idle, lessee default, loss or damage at sea.', 'Crisis del transporte dejan contenedores parados, impago del arrendatario, pérdida o daños en el mar.'] } }),
    P({ id: 'S09', sym: 'GPUX', n: ['Data center', 'Centro de datos'], rt: 'use', u: 'GPU·h', f: { val: 9000000, N: 3000000, price: 1.8, keep: 0, rev: 0, opex: 0, mnt: 0, ins: 0, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0, use: 0.3, once: 1 },
      x: { model: ['A data center pre-sells GPU hours; 1 unit = 1 GPU-hour, redeemable with the operator.', 'Un centro de datos prevende horas de GPU; 1 unidad = 1 hora de GPU, canjeable con el operador.'],
        iss: ['Gets cash before delivering the service: it is customer prepayment (a liability), not profit.', 'Cobra antes de prestar el servicio: es un anticipo de clientes (un pasivo), no beneficio.'],
        inv: ['Buys hours at 1.80 € that list at 2.10 €: the saving is the benefit, once, when the hours are used.', 'Compra a 1,80 € horas que cuestan 2,10 € en tarifa: el ahorro es el beneficio, una vez, al usarlas.'],
        back: ['Hardware inventory, power contract, service-level agreement.', 'Inventario de hardware, contrato eléctrico, acuerdo de nivel de servicio.'],
        ver: ['Redemptions can be burned on-chain when hours are delivered, so outstanding prepaid hours are public.', 'Los canjes se pueden quemar en cadena al entregar las horas, de modo que las horas pendientes son públicas.'],
        risk: ['Operator fails before delivering, hardware becomes obsolete, price of GPU hours falls below 1.80 €.', 'El operador quiebra antes de entregar, el hardware queda obsoleto, el precio de la hora de GPU cae por debajo de 1,80 €.'] } }),
    P({ id: 'S10', sym: 'WHEAT', n: ['Grain silos', 'Silos de grano'], rt: 'rcpt', u: '10 kg', f: { val: 1320000, N: 600000, price: 2.2, keep: 0, rev: 0, opex: 0, mnt: 0, ins: 0, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 3, use: 0 },
      x: { model: ['A warehouse stores farmers’ wheat and issues receipts; 1 unit = 10 kg of graded wheat.', 'Un almacén guarda trigo de agricultores y emite certificados; 1 unidad = 10 kg de trigo clasificado.'],
        iss: ['Farmers sell or pledge their receipts for cash before selling the harvest; the warehouse earns storage fees.', 'Los agricultores venden o pignoran sus certificados para obtener liquidez antes de vender la cosecha; el almacén cobra por almacenaje.'],
        inv: ['No income; storage costs about 3 % a year; the return is the grain price between harvest and sale.', 'Sin rendimientos; el almacenaje cuesta un 3 % anual; la rentabilidad es el precio del grano entre la cosecha y la venta.'],
        back: ['Weighbridge tickets, quality grading certificates, silo inventory, fire insurance.', 'Tiques de báscula, certificados de calidad, inventario del silo, seguro de incendio.'],
        ver: ['Silo level sensors and periodic stock counts against units in circulation.', 'Sensores de nivel del silo y recuentos periódicos frente a las unidades en circulación.'],
        risk: ['Spoilage, pests, fraud by the warehouse, grain price falls.', 'Deterioro, plagas, fraude del almacén, caída del precio del grano.'] } }),
    P({ id: 'S11', sym: 'ARTX', n: ['Art gallery', 'Galería de arte'], rt: 'rev', u: 'unit', f: { val: 1500000, N: 10000, price: 150, keep: 30, rev: 40000, opex: 6000, mnt: 0, ins: 9000, intr: 0, dep: 0, res: 0, pay: 100, rate: 60, freq: 1, g: 3, fee: 0, use: 0 },
      x: { model: ['A gallery owns a painting and lends it to museums for exhibition fees and licenses its image.', 'Una galería posee un cuadro y lo presta a museos a cambio de tasas de exposición y licencia su imagen.'],
        iss: ['Sells 70 % of the economic rights for 1.05 M€ while keeping the work on its walls.', 'Vende el 70 % de los derechos económicos por 1,05 M€ manteniendo la obra en sus paredes.'],
        inv: ['Small yearly share of loan fees; the real return depends on the sale price when the work is sold.', 'Pequeña parte anual de las tasas de préstamo; la rentabilidad real depende del precio cuando se venda la obra.'],
        back: ['Provenance, authenticity certificate, condition report, fine-art insurance.', 'Procedencia, certificado de autenticidad, informe de estado, seguro de arte.'],
        ver: ['Appraisals are opinions, not prices: only an actual sale proves the value.', 'Las tasaciones son opiniones, no precios: solo una venta real demuestra el valor.'],
        risk: ['Illiquid market, disputed attribution, damage, a sale below the purchase price.', 'Mercado poco líquido, atribución discutida, daños, venta por debajo del precio de compra.'] } }),
    P({ id: 'S12', sym: 'OLIVE', n: ['Olive grove', 'Olivar'], rt: 'div', u: 'unit', f: { val: 2000000, N: 2000000, price: 1, keep: 60, rev: 400000, opex: 250000, mnt: 15000, ins: 15000, intr: 0, dep: 40000, res: 0, pay: 100, rate: 0, freq: 1, g: 1, fee: 0, use: 0 },
      x: { model: ['A 100-hectare farm with 20,000 olive trees grows olives, presses them into oil and sells it; harvests alternate between strong and weak years. Costs: irrigation, fertiliser, staff, harvesting, machinery, transport, milling, insurance, maintenance.', 'Una finca de 100 hectáreas con 20.000 olivos cultiva aceituna, la transforma en aceite y lo vende; las cosechas alternan años fuertes y débiles (vecería). Costes: riego, fertilizantes, personal, recolección, maquinaria, transporte, almazara, seguros, mantenimiento.'],
        iss: ['Sells 40 % of 2,000,000 units at 1 € (800,000 €) to install drip irrigation, keeping 60 %.', 'Vende el 40 % de 2.000.000 de unidades a 1 € (800.000 €) para instalar riego por goteo, y conserva el 60 %.'],
        inv: ['One dividend a year after the oil is sold; zero in a drought year. If the contract shared the whole 80,000 € result before corporate tax, that would be 0.04 € per unit (400 € for 10,000 units); after an illustrative 25 % tax it is 0.03 € (300 €).', 'Un dividendo al año tras vender el aceite; cero en un año de sequía. Si el contrato repartiera íntegro el resultado de 80.000 € antes del Impuesto sobre Sociedades, serían 0,04 € por unidad (400 € por 10.000 unidades); tras un impuesto ilustrativo del 25 % son 0,03 € (300 €).'],
        back: ['Land titles, agricultural registry, mill delivery records.', 'Títulos de las fincas, registro agrario, registros de entrega en almazara.'],
        ver: ['Mill delivery tickets and oil sales invoices can be matched to declared revenue.', 'Los tiques de entrega en almazara y las facturas de venta se pueden casar con los ingresos declarados.'],
        risk: ['Drought, oil price swings, pests, water restrictions.', 'Sequía, oscilaciones del precio del aceite, plagas, restricciones de agua.'] } }),
    P({ id: 'S13', sym: 'HYDRO', n: ['Hydrogen storage', 'Almacenamiento de hidrógeno'], rt: 'debt', u: 'unit', f: { val: 15000000, N: 1500000, price: 10, keep: 0, rev: 2600000, opex: 700000, mnt: 300000, ins: 120000, intr: 0, dep: 0, res: 0, pay: 100, rate: 6, freq: 2, g: 0, fee: 0, use: 0 },
      x: { model: ['An operator builds a hydrogen storage site financed with a 10-year green bond; 1 unit = 10 € of principal.', 'Un operador construye un almacén de hidrógeno financiado con un bono verde a 10 años; 1 unidad = 10 € de principal.'],
        iss: ['Borrows 15 M€ and must repay it: debt is a liability, never profit.', 'Pide prestados 15 M€ y debe devolverlos: la deuda es un pasivo, nunca beneficio.'],
        inv: ['6 % coupon paid twice a year and the principal back at maturity, if the operator stays solvent.', 'Cupón del 6 % pagado dos veces al año y el principal al vencimiento, si el operador sigue siendo solvente.'],
        back: ['Construction permits, offtake contracts, security over the plant (if the bond is secured).', 'Licencias de obra, contratos de compra, garantía sobre la planta (si el bono es garantizado).'],
        ver: ['Coupon payments are public on-chain if paid in SOST; covenants need audited accounts.', 'Los pagos de cupón son públicos en cadena si se pagan en SOST; los covenants requieren cuentas auditadas.'],
        risk: ['Technology risk, offtaker default, refinancing at maturity, insolvency with other creditors ranking first.', 'Riesgo tecnológico, impago del comprador, refinanciación al vencimiento, insolvencia con otros acreedores por delante.'] } }),
    P({ id: 'S14', sym: 'SILVR', n: ['Silver reserve', 'Reserva de plata'], rt: 'rcpt', u: 'oz', f: { val: 24000000, N: 800000, price: 30, keep: 0, rev: 84000, opex: 30000, mnt: 0, ins: 20000, intr: 0, dep: 0, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0.35, use: 0 },
      x: { model: ['A custodian vaults silver bars; 1 unit = 1 troy ounce. Silver is bulkier than gold, so storage costs more.', 'Un custodio guarda lingotes de plata; 1 unidad = 1 onza troy. La plata ocupa más que el oro, así que la custodia cuesta más.'],
        iss: ['Sells units at the silver price and earns the storage fee; it must hold the metal first.', 'Vende las unidades al precio de la plata y cobra la custodia; antes debe tener el metal.'],
        inv: ['No income; return = silver price change minus ≈0.35 % a year storage.', 'Sin rendimientos; rentabilidad = variación del precio de la plata menos ≈0,35 % anual de custodia.'],
        back: ['Bar list (refiner, serial, weight), vault audit reports, insurance.', 'Lista de lingotes (refinador, serie, peso), informes de auditoría de la cámara, seguro.'],
        ver: ['Proof of reserves (bar list vs. units) plus proof that the bars are not pledged elsewhere.', 'Prueba de reservas (lista de lingotes frente a unidades) más prueba de que no están pignorados en otro sitio.'],
        risk: ['Silver is more volatile than gold; custodian fraud; storage costs above the price gain.', 'La plata es más volátil que el oro; fraude del custodio; custodia más cara que la subida del precio.'] } }),
    P({ id: 'S15', sym: 'HOMES', n: ['Residential housing', 'Viviendas'], rt: 'div', u: 'unit', f: { val: 10000000, N: 50000, price: 200, keep: 60, rev: 520000, opex: 90000, mnt: 60000, ins: 15000, intr: 110000, dep: 0, res: 10, pay: 100, rate: 0, freq: 12, g: 2, fee: 0, use: 0 },
      x: { model: ['A company owns a 60-flat building and lets it on residential leases; rents arrive monthly.', 'Una sociedad posee un edificio de 60 viviendas y las alquila; las rentas llegan cada mes.'],
        iss: ['Raises 4 M€ selling 40 % of the units to renovate the building.', 'Obtiene 4 M€ vendiendo el 40 % de las unidades para rehabilitar el edificio.'],
        inv: ['Monthly dividends from rents; value follows the housing market.', 'Dividendos mensuales de las rentas; el valor sigue al mercado de vivienda.'],
        back: ['Land-registry extract per flat, cadastral references, energy certificates, leases.', 'Nota simple por vivienda, referencias catastrales, certificados energéticos, contratos.'],
        ver: ['Rent receipts against leases; registry extracts show mortgages and seizures.', 'Cobros de alquiler frente a contratos; las notas registrales muestran hipotecas y embargos.'],
        risk: ['Tenant default, rent regulation, vacancy, major repairs, house prices falling.', 'Impagos, regulación de alquileres, viviendas vacías, grandes reparaciones, bajada de precios.'] } }),
    P({ id: 'S16', sym: 'PIGFARM', n: ['Pig farm', 'Explotación porcina'], rt: 'div', u: 'unit', f: { val: 3000000, N: 3000000, price: 1, keep: 55, rev: 2640000, opex: 2100000, mnt: 80000, ins: 40000, intr: 60000, dep: 150000, res: 20, pay: 100, rate: 0, freq: 2, g: 0, fee: 0, use: 0 },
      x: { model: ['A finishing farm with 6,000 places buys piglets at about 20 kg and raises them to about 110 kg in roughly four months: about 2.6 batches and 15,000 pigs a year, sold to slaughterhouses by live weight. Feed is about two thirds of all costs; then piglets, staff, energy, veterinary care, slurry management and insurance.', 'Una granja de cebo con 6.000 plazas compra lechones de unos 20 kg y los cría hasta unos 110 kg en unos cuatro meses: unas 2,6 tandas y 15.000 cerdos al año, vendidos a mataderos por peso vivo. El pienso supone unos dos tercios de los costes; después, lechones, personal, energía, veterinario, gestión de purines y seguros.'],
        iss: ['Sells 45 % of 3,000,000 units at 1 € (1,350,000 €) to modernise ventilation and slurry treatment, keeping 55 %.', 'Vende el 45 % de 3.000.000 de unidades a 1 € (1.350.000 €) para modernizar la ventilación y el tratamiento de purines, y conserva el 55 %.'],
        inv: ['Two payments a year, after batches are sold. In this example, 20 % of the profit after tax is kept as a reserve against disease outbreaks and feed-price spikes; if the rest were distributed, that would be 0.042 € per unit (420 € gross for 10,000 units). A bad batch can mean no payment at all.', 'Dos pagos al año, tras vender las tandas. En este ejemplo, el 20 % del beneficio después de impuestos se guarda como reserva frente a brotes sanitarios y subidas del pienso; si se repartiera el resto, serían 0,042 € por unidad (420 € brutos por 10.000 unidades). Una tanda mala puede significar ningún pago.'],
        back: ['Farm licence and livestock register (holding code), animal-movement records, slaughterhouse settlements.', 'Licencia de la explotación y registro ganadero (código REGA), guías de movimiento de animales, liquidaciones del matadero.'],
        ver: ['Movement guides in and out, slaughterhouse weight tickets and feed invoices can be reconciled batch by batch with the declared income and costs.', 'Las guías de entrada y salida, los tiques de peso del matadero y las facturas de pienso pueden cuadrarse tanda a tanda con los ingresos y costes declarados.'],
        risk: ['Animal disease (e.g. African swine fever) and forced culling, feed and pork price swings, export bans, environmental permits for slurry, animal-welfare rules.', 'Enfermedades (p. ej. peste porcina africana) y sacrificios obligatorios, oscilaciones del pienso y del precio del cerdo, cierres de exportación, permisos ambientales de purines, normas de bienestar animal.'] } }),
    P({ id: 'S17', sym: 'DAIRY', n: ['Dairy farm', 'Explotación de vacuno lechero'], rt: 'rev', u: 'unit', f: { val: 4200000, N: 1000000, price: 2, keep: 50, rev: 2100000, opex: 1600000, mnt: 90000, ins: 35000, intr: 70000, dep: 180000, res: 0, pay: 100, rate: 3, freq: 12, g: 0, fee: 0, use: 0 },
      x: { model: ['400 cows each give about 11,000 litres a year, collected every two days by a dairy that pays monthly per litre and per quality (fat, protein, hygiene). Calves and culled cows add a smaller income. Costs: feed and forage, staff (milking twice a day, every day), vet and reproduction, energy, bedding, machinery.', '400 vacas dan unos 11.000 litros al año cada una, que una central lechera recoge cada dos días y paga mensualmente por litro y por calidad (grasa, proteína, higiene). Los terneros y las vacas de desvieje aportan un ingreso menor. Costes: alimentación y forraje, personal (ordeño dos veces al día, todos los días), veterinario y reproducción, energía, cama, maquinaria.'],
        iss: ['Sells 50 % of 1,000,000 units at 2 € (1,000,000 €) to install milking robots, keeping 50 %.', 'Vende el 50 % de 1.000.000 de unidades a 2 € (1.000.000 €) para instalar robots de ordeño, y conserva el 50 %.'],
        inv: ['Unit holders get 3 % of the monthly milk revenue, paid before profit: 63,000 € a year, 0.063 € per unit. 10,000 units (20,000 €) would receive about 630 € a year, about 52 € a month, gross. Lower milk prices or yields mean smaller payments.', 'Los titulares reciben el 3 % de los ingresos mensuales por leche, antes del beneficio: 63.000 € al año, 0,063 € por unidad. 10.000 unidades (20.000 €) recibirían unos 630 € al año, unos 52 € al mes, brutos. Con menos precio o menos leche, los pagos bajan.'],
        back: ['Livestock register, milk-collection contract, monthly dairy statements with litres and quality.', 'Registro ganadero, contrato de recogida de leche, liquidaciones mensuales de la central con litros y calidad.'],
        ver: ['The dairy’s monthly statements (an independent buyer) state litres and price; they can be checked against the revenue share paid.', 'Las liquidaciones mensuales de la central (un comprador independiente) indican litros y precio; se pueden contrastar con la participación pagada.'],
        risk: ['Milk price set by buyers, feed costs, herd diseases, heat stress, water, nitrate rules, dependence on one buyer.', 'Precio de la leche fijado por los compradores, coste de la alimentación, enfermedades del rebaño, estrés térmico, agua, normativa de nitratos, dependencia de un solo comprador.'] } }),
    P({ id: 'S18', sym: 'SHEEP', n: ['Sheep farm and cheese dairy', 'Explotación ovina y quesería'], rt: 'use', u: 'kg', f: { val: 1800000, N: 40000, price: 14, keep: 0, rev: 1100000, opex: 820000, mnt: 40000, ins: 15000, intr: 20000, dep: 60000, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0, use: 1.5, once: 1 },
      x: { model: ['1,200 milking ewes graze extensive pasture; their milk is made into cured cheese on the farm, which needs 6 to 12 months in the cellar before it can be sold. Lambs and some wool add income. The problem: costs are paid today, the cheese is only sold a year later.', '1.200 ovejas de ordeño pastan en régimen extensivo; su leche se transforma en la propia finca en queso curado, que necesita de 6 a 12 meses en bodega antes de poder venderse. Los corderos y algo de lana aportan ingresos. El problema: los costes se pagan hoy y el queso se vende un año después.'],
        iss: ['Pre-sells this year’s cheese: 40,000 units, each redeemable for 1 kg of 12-month cured cheese, at 14 € (560,000 €) to finance the curing period. CAPPED_REISSUABLE: a new batch each year, up to the maximum.', 'Prevende el queso de este año: 40.000 unidades, cada una canjeable por 1 kg de queso curado 12 meses, a 14 € (560.000 €) para financiar la curación. CAPPED_REISSUABLE: una tanda nueva cada año, hasta el máximo.'],
        inv: ['No cash income: the benefit is the cheese. 100 units (1,400 €) give 100 kg when the batch is ready; at an illustrative shop price of 15.50 € that is about 150 € of value. If the batch fails or the farm closes, the holder is an unsecured creditor.', 'Sin ingresos en efectivo: el beneficio es el queso. 100 unidades (1.400 €) dan 100 kg cuando la tanda esté lista; a un precio ilustrativo en tienda de 15,50 € son unos 150 € de valor. Si la tanda falla o la quesería cierra, el titular es un acreedor sin garantía.'],
        back: ['Livestock register, health register of the cheese dairy, cellar stock records and batch labels.', 'Registro ganadero, registro sanitario de la quesería, registros de existencias en bodega y etiquetas de lote.'],
        ver: ['Batch numbers and weights in the cellar can be audited and their hashes recorded; the chain only proves which units exist and who redeemed them, never that the cheese exists.', 'Los números y pesos de lote en bodega pueden auditarse y registrar sus hashes; la cadena solo prueba qué unidades existen y quién las canjeó, nunca que el queso exista.'],
        risk: ['Batch spoilage, food-safety recalls, drought and pasture, labour shortage, cheese price; redemption depends on the operator.', 'Pérdida de lotes, alertas sanitarias, sequía y pastos, falta de pastores, precio del queso; el canje depende del operador.'] } }),
    P({ id: 'S19', sym: 'POULTRY', n: ['Poultry farm', 'Granja avícola'], rt: 'debt', u: 'unit', f: { val: 1800000, N: 180000, price: 10, keep: 0, rev: 3300000, opex: 2750000, mnt: 70000, ins: 30000, intr: 0, dep: 180000, res: 0, pay: 100, rate: 5.5, freq: 2, g: 0, fee: 0, use: 0 },
      x: { model: ['60,000 free-range laying hens each lay about 300 eggs a year; eggs are graded, packed and sold to supermarkets weekly. Each flock is kept about 72 weeks, then replaced. Costs: feed, point-of-lay pullets, staff, packing, energy, vet care, manure.', '60.000 gallinas camperas ponen unos 300 huevos al año cada una; los huevos se clasifican, envasan y venden semanalmente a supermercados. Cada lote de gallinas se mantiene unas 72 semanas y se repone. Costes: pienso, pollitas de recría, personal, envasado, energía, veterinario, gallinaza.'],
        iss: ['Borrows 1,800,000 € (180,000 units at 10 €) at an illustrative 5.5 % for 5 years to convert cages into free-range barns. Units are a loan, not ownership.', 'Pide prestados 1.800.000 € (180.000 unidades a 10 €) a un 5,5 % ilustrativo durante 5 años para convertir jaulas en naves camperas. Las unidades son un préstamo, no propiedad.'],
        inv: ['A fixed coupon of 0.55 € per unit a year, in two payments: 10,000 units (100,000 €) receive 5,500 € a year, gross, and the 100,000 € back at maturity — if the farm can pay. Holders do not share in extra profit.', 'Un cupón fijo de 0,55 € por unidad al año, en dos pagos: 10.000 unidades (100.000 €) reciben 5.500 € al año, brutos, y los 100.000 € al vencimiento — si la granja puede pagar. Los titulares no participan del beneficio extra.'],
        back: ['Loan agreement and security (e.g. a pledge on equipment), livestock register, egg-packing centre registration.', 'Contrato de préstamo y garantías (p. ej. prenda sobre equipos), registro ganadero, registro del centro de embalaje de huevos.'],
        ver: ['Coupon payments can be recorded on-chain as they happen; repayment capacity is checked from audited accounts and supermarket invoices.', 'Los pagos de cupón pueden registrarse en la cadena según se hacen; la capacidad de pago se comprueba con cuentas auditadas y facturas a supermercados.'],
        risk: ['Avian flu and culling, feed prices, buyer concentration, welfare rules, default of the borrower.', 'Gripe aviar y sacrificios, precio del pienso, concentración de compradores, normas de bienestar, impago del prestatario.'] } }),
    P({ id: 'S20', sym: 'SKIRESORT', n: ['Ski resort', 'Estación de esquí'], rt: 'div', u: 'unit', f: { val: 60000000, N: 6000000, price: 10, keep: 70, rev: 18000000, opex: 11500000, mnt: 1800000, ins: 400000, intr: 600000, dep: 2500000, res: 30, pay: 100, rate: 0, freq: 1, g: 1, fee: 0, use: 0 },
      x: { model: ['About 250,000 skier-days in a 120-day season: lift passes are about two thirds of income, then ski rental, ski school, restaurants and parking. Almost all revenue arrives in four months; lifts, snowmaking, staff and grooming are fixed costs, and a winter without snow can wipe out the year.', 'Unos 250.000 días de esquí en una temporada de 120 días: los forfaits son unos dos tercios de los ingresos; después, alquiler de material, escuela, restaurantes y aparcamiento. Casi todo llega en cuatro meses; remontes, nieve artificial, personal y pisapistas son costes fijos, y un invierno sin nieve puede arruinar el año.'],
        iss: ['Sells 30 % of 6,000,000 units at 10 € (18,000,000 €) to build a new gondola and expand snowmaking, keeping 70 %.', 'Vende el 30 % de 6.000.000 de unidades a 10 € (18.000.000 €) para construir una telecabina y ampliar la producción de nieve, y conserva el 70 %.'],
        inv: ['One payment after the season. 30 % of the profit after tax is kept for poor-snow years; if the rest were distributed, 0.105 € per unit (1,050 € gross for 10,000 units, about 1 %). In a bad winter, nothing.', 'Un pago tras la temporada. El 30 % del beneficio después de impuestos se reserva para años de poca nieve; si se repartiera el resto, 0,105 € por unidad (1.050 € brutos por 10.000 unidades, alrededor del 1 %). En un mal invierno, nada.'],
        back: ['Public mountain concession, lift operating permits, lift-access gate counts, audited accounts.', 'Concesión pública del monte, permisos de explotación de remontes, recuentos de los torniquetes, cuentas auditadas.'],
        ver: ['Gate scans per day and ticket sales are logged electronically and can be summarised into daily hashes; the concession and its expiry date are public documents.', 'Los pasos por torniquete y las ventas de forfaits se registran electrónicamente y pueden resumirse en hashes diarios; la concesión y su caducidad son documentos públicos.'],
        risk: ['Snow and climate change, concession renewal, lift accidents, energy cost of snowmaking, tourism downturns.', 'Nieve y cambio climático, renovación de la concesión, accidentes en remontes, coste energético de la nieve artificial, caídas del turismo.'] } }),
    P({ id: 'S21', sym: 'AQUAFARM', n: ['Fish farm', 'Explotación acuícola'], rt: 'rev', u: 'unit', f: { val: 12000000, N: 2400000, price: 5, keep: 60, rev: 8250000, opex: 6300000, mnt: 350000, ins: 250000, intr: 200000, dep: 500000, res: 0, pay: 100, rate: 4, freq: 1, g: 0, fee: 0, use: 0 },
      x: { model: ['Sea cages hold sea bream and sea bass: juveniles from a hatchery grow 18 to 24 months to market size, fed by boat several times a day. About 1,500 tonnes a year are harvested and sold fresh. Feed is the main cost; the key figures are biomass in the water, feed conversion ratio and mortality.', 'Jaulas marinas con dorada y lubina: los alevines de criadero crecen de 18 a 24 meses hasta talla comercial, alimentados desde barcos varias veces al día. Se cosechan unas 1.500 toneladas al año que se venden en fresco. El pienso es el principal coste; las cifras clave son la biomasa en el agua, el índice de conversión del pienso y la mortalidad.'],
        iss: ['Sells 40 % of 2,400,000 units at 5 € (4,800,000 €) to add four offshore cages and an automatic feeding barge, keeping 60 %.', 'Vende el 40 % de 2.400.000 unidades a 5 € (4.800.000 €) para añadir cuatro jaulas en mar abierto y una plataforma de alimentación automática, y conserva el 60 %.'],
        inv: ['4 % of yearly harvest sales go to unit holders before profit: 330,000 €, 0.1375 € per unit. 10,000 units (50,000 €) would receive about 1,375 € a year, gross. A storm or disease that kills the stock means little or no harvest.', 'El 4 % de las ventas anuales de cosecha va a los titulares antes del beneficio: 330.000 €, 0,1375 € por unidad. 10.000 unidades (50.000 €) recibirían unos 1.375 € al año, brutos. Un temporal o una enfermedad que mate el stock significa poca o ninguna cosecha.'],
        back: ['Marine aquaculture concession, environmental permit, stock records per cage, sales invoices.', 'Concesión de acuicultura marina, autorización ambiental, registros de stock por jaula, facturas de venta.'],
        ver: ['Biomass estimates, feed delivered and harvest weights can be reconciled; sales invoices to wholesalers can be audited and their totals hashed on-chain.', 'Las estimaciones de biomasa, el pienso suministrado y los pesos de cosecha pueden cuadrarse; las facturas a mayoristas pueden auditarse y su total registrarse como hash en la cadena.'],
        risk: ['Storms and escapes, disease and mortality, algae blooms, feed prices, fish prices, concession renewal.', 'Temporales y escapes, enfermedades y mortalidad, mareas de algas, precio del pienso, precio del pescado, renovación de la concesión.'] } }),
    P({ id: 'S22', sym: 'COPPER', n: ['Copper mine', 'Mina de cobre'], rt: 'div', u: 'unit', f: { val: 150000000, N: 15000000, price: 10, keep: 70, rev: 102000000, opex: 62000000, mnt: 8000000, ins: 1500000, intr: 4500000, dep: 14000000, res: 20, pay: 100, rate: 0, freq: 2, g: -8, fee: 0, use: 0 },
      x: { model: ['An open-pit mine blasts and hauls ore to a concentrator that crushes, grinds and floats it into copper concentrate, sold to smelters at the world copper price minus treatment charges: about 12,000 tonnes of copper a year, for a mine life of about 12 years. Costs: diesel and trucks, energy, explosives, water, staff, tailings, closure fund.', 'Una mina a cielo abierto vuela y transporta mineral hasta una planta que lo tritura, muele y flota para obtener concentrado de cobre, vendido a fundiciones al precio mundial del cobre menos los costes de tratamiento: unas 12.000 toneladas de cobre al año, con una vida de unos 12 años. Costes: gasóleo y camiones, energía, explosivos, agua, personal, relaves, fondo de cierre.'],
        iss: ['Sells 30 % of 15,000,000 units at 10 € (45,000,000 €) to expand the concentrator, keeping 70 %. Unlike MROY, holders share profit (not gross sales), so costs matter to them.', 'Vende el 30 % de 15.000.000 de unidades a 10 € (45.000.000 €) para ampliar la planta, y conserva el 70 %. A diferencia de MROY, los titulares participan del beneficio (no de las ventas brutas), así que los costes les afectan.'],
        inv: ['Two payments a year. 20 % of the profit after tax is kept for the closure fund and sustaining capital; if the rest were distributed, 0.48 € per unit (4,800 € gross for 10,000 units). The mine is depleting: in this example the value of each unit is assumed to fall about 8 % a year, reaching close to zero when the ore runs out.', 'Dos pagos al año. El 20 % del beneficio después de impuestos se guarda para el fondo de cierre y las inversiones de mantenimiento; si se repartiera el resto, 0,48 € por unidad (4.800 € brutos por 10.000 unidades). La mina se agota: en este ejemplo se supone que el valor de cada unidad cae un 8 % al año y se acerca a cero cuando se acaba el mineral.'],
        back: ['Mining concession, reserves report by a qualified person (e.g. JORC/NI 43-101), smelter contracts, environmental and closure permits.', 'Concesión minera, informe de reservas de una persona cualificada (p. ej. JORC/NI 43-101), contratos con fundiciones, permisos ambientales y de cierre.'],
        ver: ['Assay results, tonnes shipped and smelter settlements can be audited; the reserves report is the key document and the chain cannot check it.', 'Los ensayos de ley, las toneladas expedidas y las liquidaciones de la fundición pueden auditarse; el informe de reservas es el documento clave y la cadena no puede comprobarlo.'],
        risk: ['Copper price, ore grade lower than modelled, tailings-dam failure, water and community conflicts, permits, depletion, closure costs.', 'Precio del cobre, ley del mineral menor de lo previsto, rotura de balsas de relaves, conflictos por el agua y con comunidades, permisos, agotamiento, costes de cierre.'] } }),
    P({ id: 'S23', sym: 'HOTEL', n: ['Resort hotel', 'Complejo hotelero'], rt: 'use', u: 'night', f: { val: 25000000, N: 20000, price: 110, keep: 0, rev: 9500000, opex: 6800000, mnt: 500000, ins: 150000, intr: 600000, dep: 900000, res: 0, pay: 0, rate: 0, freq: 1, g: 0, fee: 0, use: 22, once: 1 },
      x: { model: ['A 180-room beach resort earns from rooms (occupancy × average daily rate), restaurants, spa and events; about 70 % average occupancy, much higher in summer. Costs: staff, cleaning and laundry, food, energy, commissions to booking platforms (often 15–20 %), maintenance.', 'Un complejo de playa de 180 habitaciones ingresa por habitaciones (ocupación × tarifa media diaria), restaurantes, spa y eventos; ocupación media de alrededor del 70 %, mucho más en verano. Costes: personal, limpieza y lavandería, alimentación, energía, comisiones a plataformas de reserva (a menudo del 15–20 %), mantenimiento.'],
        iss: ['Pre-sells 20,000 room nights as units at 110 € (2,200,000 €) to renovate rooms before the season, avoiding platform commissions. CAPPED_REISSUABLE: new nights each season.', 'Prevende 20.000 noches de habitación como unidades a 110 € (2.200.000 €) para reformar las habitaciones antes de la temporada, evitando las comisiones de las plataformas. CAPPED_REISSUABLE: nuevas noches cada temporada.'],
        inv: ['No cash income: each unit is redeemed for one night. Against an illustrative average rate of 132 €, the saving is about 22 € a night: 10 units (1,100 €) save about 220 €. Units are transferable, so an unused night can be sold; availability on given dates is not guaranteed.', 'Sin ingresos en efectivo: cada unidad se canjea por una noche. Frente a una tarifa media ilustrativa de 132 €, el ahorro es de unos 22 € por noche: 10 unidades (1.100 €) ahorran unos 220 €. Las unidades son transferibles, así que una noche no usada puede venderse; no se garantiza disponibilidad en fechas concretas.'],
        back: ['Tourism licence, property deed or lease, booking system records.', 'Licencia turística, escritura o arrendamiento del inmueble, registros del sistema de reservas.'],
        ver: ['Each redemption (unit burned at check-in) can be matched with the booking system; occupancy statistics are reported to the tourism authority.', 'Cada canje (unidad quemada al registrar la entrada) puede casarse con el sistema de reservas; las estadísticas de ocupación se comunican a la autoridad turística.'],
        risk: ['Seasonality, travel downturns, overbooking, operator insolvency (unredeemed nights become an unsecured claim), consumer-protection rules.', 'Estacionalidad, caídas del turismo, overbooking, insolvencia del operador (las noches no canjeadas pasan a ser un crédito sin garantía), normas de protección del consumidor.'] } }),
    P({ id: 'S24', sym: 'GREENHOUSE', n: ['Greenhouse farm', 'Explotación de invernaderos'], rt: 'rev', u: 'unit', f: { val: 14000000, N: 1400000, price: 5, keep: 50, rev: 9000000, opex: 6900000, mnt: 300000, ins: 150000, intr: 250000, dep: 700000, res: 0, pay: 100, rate: 3, freq: 4, g: 0, fee: 0, use: 0 },
      x: { model: ['20 hectares of glasshouses grow tomatoes and peppers year-round in controlled climate, about 500 tonnes per hectare, sold to cooperatives and supermarkets weekly. Crops are planted in cycles; energy for heating and lighting, labour for harvesting, and water are the main costs.', '20 hectáreas de invernadero cultivan tomate y pimiento todo el año en clima controlado, unas 500 toneladas por hectárea, vendidas semanalmente a cooperativas y supermercados. Los cultivos se plantan por ciclos; la energía de calefacción e iluminación, la mano de obra de recolección y el agua son los principales costes.'],
        iss: ['Sells 50 % of 1,400,000 units at 5 € (3,500,000 €) to install heat pumps, LED lighting and water recycling, keeping 50 %.', 'Vende el 50 % de 1.400.000 unidades a 5 € (3.500.000 €) para instalar bombas de calor, iluminación LED y recirculación de agua, y conserva el 50 %.'],
        inv: ['3 % of produce sales go to unit holders each quarter, before profit: 270,000 € a year, about 0.19 € per unit. 10,000 units (50,000 €) would receive about 1,930 € a year, gross, more in high-price quarters and less in others.', 'El 3 % de las ventas de hortalizas va a los titulares cada trimestre, antes del beneficio: 270.000 € al año, unos 0,19 € por unidad. 10.000 unidades (50.000 €) recibirían unos 1.930 € al año, brutos, más en los trimestres de precio alto y menos en otros.'],
        back: ['Land titles, water rights, cooperative delivery records, food-safety certifications.', 'Títulos de las fincas, derechos de agua, registros de entrega a la cooperativa, certificaciones de seguridad alimentaria.'],
        ver: ['Weekly cooperative settlements state kilos and prices; their totals can be hashed each quarter and compared with what was paid.', 'Las liquidaciones semanales de la cooperativa indican kilos y precios; sus totales pueden registrarse como hash cada trimestre y compararse con lo pagado.'],
        risk: ['Energy prices, crop viruses and pests, water scarcity, price collapses in gluts, storms damaging structures, labour availability.', 'Precio de la energía, virus y plagas, escasez de agua, hundimiento de precios por exceso de oferta, temporales que dañan estructuras, disponibilidad de mano de obra.'] } }),
    P({ id: 'S25', sym: 'BATTERY', n: ['Battery storage plant', 'Planta de almacenamiento con baterías'], rt: 'div', u: 'unit', f: { val: 40000000, N: 4000000, price: 10, keep: 60, rev: 4500000, opex: 600000, mnt: 400000, ins: 200000, intr: 700000, dep: 1500000, res: 10, pay: 100, rate: 0, freq: 4, g: -4, fee: 0, use: 0 },
      x: { model: ['A 50 MW / 100 MWh lithium battery plant buys electricity when it is cheap and sells it when it is expensive (arbitrage), and is paid by the grid operator for frequency control and for being available at peak hours (capacity). Income varies with price spreads; cells lose capacity every year and are replaced after about 10–15 years.', 'Una planta de baterías de litio de 50 MW / 100 MWh compra electricidad cuando es barata y la vende cuando es cara (arbitraje), y cobra del operador del sistema por regular la frecuencia y por estar disponible en las horas punta (capacidad). Los ingresos varían con la diferencia de precios; las celdas pierden capacidad cada año y se sustituyen tras unos 10–15 años.'],
        iss: ['Sells 40 % of 4,000,000 units at 10 € (16,000,000 €) to finance the plant together with a bank loan, keeping 60 %.', 'Vende el 40 % de 4.000.000 de unidades a 10 € (16.000.000 €) para financiar la planta junto con un préstamo bancario, y conserva el 60 %.'],
        inv: ['Quarterly dividends. After keeping 10 % as a reserve, the distributed profit would be 742,500 € a year: about 0.186 € per unit (1,856 € gross for 10,000 units). Battery degradation is modelled as a 4 % yearly loss in value.', 'Dividendos trimestrales. Tras guardar un 10 % como reserva, el beneficio repartido sería de 742.500 € al año: unos 0,186 € por unidad (1.856 € brutos por 10.000 unidades). La degradación de las baterías se modela como una pérdida de valor del 4 % anual.'],
        back: ['Grid-connection permit, registration as a market participant, grid-operator service contracts, warranty of the cell supplier.', 'Permiso de acceso y conexión a la red, alta como sujeto del mercado, contratos de servicios con el operador del sistema, garantía del fabricante de celdas.'],
        ver: ['Energy bought and sold is metered and settled by the market operator, so revenue can be reconciled with public market data; state of health of the cells is reported by the battery management system.', 'La energía comprada y vendida se mide y liquida por el operador del mercado, de modo que los ingresos pueden cuadrarse con datos públicos del mercado; el estado de salud de las celdas lo informa el sistema de gestión de baterías.'],
        risk: ['Narrowing price spreads as more batteries are built, fire, cell degradation faster than expected, grid-service rule changes, technology obsolescence.', 'Reducción de la diferencia de precios al construirse más baterías, incendio, degradación más rápida de lo previsto, cambios en las reglas de servicios de red, obsolescencia tecnológica.'] } }),
    P({ id: 'MINE', sym: 'MROY', n: ['Mine Royalty Units', 'Mine Royalty Units (regalías mineras)'], rt: 'roy', u: 'unit', f: { val: 5000000, N: 1000000, price: 5, keep: 20, rev: 18000000, opex: 11000000, mnt: 2500000, ins: 400000, intr: 900000, dep: 0, res: 0, pay: 100, rate: 2, freq: 4, g: -5, fee: 0, use: 0 },
      x: { model: ['A copper mine sells a 2 % net-smelter-return royalty on its metal sales; holders receive it quarterly.', 'Una mina de cobre vende una regalía del 2 % sobre las ventas netas de fundición; los titulares la cobran cada trimestre.'],
        iss: ['Receives 4 M€ now (80 % of the units sold) instead of borrowing; pays 2 % of sales for the life of the mine.', 'Recibe 4 M€ ahora (80 % de las unidades vendidas) en lugar de endeudarse; paga el 2 % de las ventas durante la vida de la mina.'],
        inv: ['Paid on sales, not on profit, so it survives cost overruns; it ends when the ore runs out, so value falls as reserves deplete.', 'Se cobra sobre ventas, no sobre beneficio, así que resiste sobrecostes; termina cuando se agota el mineral, por eso su valor baja a medida que se agotan las reservas.'],
        back: ['Mining concession, reserve report by a qualified person, offtake contracts, smelter statements.', 'Concesión minera, informe de reservas de una persona cualificada, contratos de venta, liquidaciones de fundición.'],
        ver: ['Smelter settlement statements and export records against declared sales.', 'Liquidaciones de fundición y registros de exportación frente a las ventas declaradas.'],
        risk: ['Metal price falls, mine closure, reserves smaller than reported, permits revoked, the operator under-reporting sales.', 'Caída del precio del metal, cierre de la mina, reservas menores de lo informado, permisos revocados, el operador declara menos ventas.'] } })
  ];

  // ---------- model ----------
  function model(c, f, inv, years, cit, wht) {
    var r = {};
    var costs = f.opex + f.mnt + f.ins + f.intr + f.dep;
    r.costs = costs; r.ebitPre = f.rev - costs;
    r.raised = f.N * (1 - f.keep / 100) * f.price;
    var pool = 0, coEBT = r.ebitPre, cash = true;
    if (c.rt === 'rev' || c.rt === 'roy') { pool = f.rev * f.rate / 100; coEBT = r.ebitPre - pool; }
    else if (c.rt === 'debt') { pool = f.N * f.price * f.rate / 100; coEBT = r.ebitPre - pool; }
    else if (c.rt === 'rcpt' || c.rt === 'use') { cash = false; }
    r.tax = Math.max(0, coEBT) * cit / 100; r.coEBT = coEBT; r.coNet = coEBT - r.tax;
    if (c.rt === 'div') {
      r.reserve = Math.max(0, r.coNet) * f.res / 100;
      pool = Math.max(0, r.coNet - r.reserve) * f.pay / 100;
      r.retained = r.coNet - pool;
    } else { r.reserve = 0; r.retained = r.coNet; }
    r.pool = pool; r.cash = cash;
    r.ownPool = pool * f.keep / 100; r.invPool = pool - r.ownPool;
    r.ownWht = r.ownPool * wht / 100; r.invWht = r.invPool * wht / 100;
    // the investor
    var u = f.price > 0 ? inv / f.price : 0, sh = f.N > 0 ? u / f.N : 0;
    r.u = u; r.sh = sh;
    var gross = pool * sh, useV = (c.rt === 'use') ? u * f.use : 0;
    r.gross = gross; r.wht = gross * wht / 100; r.feeCost = inv * f.fee / 100; r.useV = useV;
    r.net = gross - r.wht - r.feeCost;
    r.yG = inv > 0 ? (gross + useV) / inv : 0; r.yN = inv > 0 ? (r.net + useV) / inv : 0;
    var end = inv * Math.pow(1 + f.g / 100, years), cum = 0;
    for (var y = 0; y < years; y++) cum += r.net + (f.once && y > 0 ? 0 : useV);
    if (c.rt === 'debt') end = inv;   // principal back at maturity, if the issuer can pay
    r.end = end; r.cum = cum; r.total = cum + end - inv;
    return r;
  }

  // ---------- formatting ----------
  var CUR = 'EUR';
  function money(v, d) {
    if (!isFinite(v)) v = 0;
    var dd = d == null ? (Math.abs(v) >= 100 ? 0 : 2) : d;
    var loc = lang() === 'es' ? 'es-ES' : 'en-GB';
    if (CUR === 'EUR' || CUR === 'USD') { try { return new Intl.NumberFormat(loc, { style: 'currency', currency: CUR, maximumFractionDigits: dd, minimumFractionDigits: dd }).format(v); } catch (e) { /* fall through */ } }
    return new Intl.NumberFormat(loc, { maximumFractionDigits: dd, minimumFractionDigits: dd }).format(v) + ' ' + CUR;
  }
  function num(v, d) { return new Intl.NumberFormat(lang() === 'es' ? 'es-ES' : 'en-GB', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: 0 }).format(isFinite(v) ? v : 0); }
  function pct(v, d) { return num(v * 100, d == null ? 2 : d) + ' %'; }

  // ---------- simulator UI ----------
  var FIELDS = [   // key, en, es, step, adv-only, help en, help es
    ['val', 'Asset value (hypothetical)', 'Valor del activo (hipotético)', 1000, 0, 'What the physical asset is worth today.', 'Lo que vale hoy el activo físico.'],
    ['N', 'Digital units', 'Unidades digitales', 1, 0, 'Maximum supply of the asset.', 'Suministro máximo del activo.'],
    ['price', 'Price per unit', 'Precio por unidad', 0.01, 0, 'Initial sale price.', 'Precio de venta inicial.'],
    ['keep', 'Kept by the owner %', 'Conservado por el propietario %', 1, 0, 'The rest is offered to investors.', 'El resto se ofrece a inversores.'],
    ['rev', 'Annual revenue', 'Ingresos anuales', 1000, 0, 'Sales, rents, leasing, fees…', 'Ventas, rentas, alquileres, comisiones…'],
    ['opex', 'Operating costs', 'Gastos operativos', 1000, 0, 'Staff, energy, management, local taxes.', 'Personal, energía, gestión, tributos locales.'],
    ['mnt', 'Maintenance', 'Mantenimiento', 1000, 1, 'Repairs and upkeep.', 'Reparaciones y conservación.'],
    ['ins', 'Insurance', 'Seguros', 1000, 1, 'Premiums.', 'Primas.'],
    ['intr', 'Interest on existing debt', 'Intereses de deuda existente', 1000, 1, 'Bank debt of the company (not the tokens).', 'Deuda bancaria de la empresa (no los tokens).'],
    ['dep', 'Depreciation', 'Amortización', 1000, 1, 'Wear of the asset; reduces taxable profit, not cash.', 'Desgaste del activo; reduce el beneficio fiscal, no la caja.'],
    ['res', 'Reserves / reinvestment %', 'Reservas / reinversión %', 1, 1, 'Profit kept in the company before distributing.', 'Beneficio que se queda en la empresa antes de repartir.'],
    ['pay', 'Share of the rest distributed %', 'Parte del resto que se reparte %', 1, 1, 'Only legally distributable profit can be paid.', 'Solo se puede repartir el beneficio legalmente distribuible.'],
    ['rate', 'Royalty / revenue-share / coupon %', 'Royalty / participación / cupón %', 0.1, 0, 'Used by revenue-share, royalty and debt units.', 'Lo usan las unidades de ingresos, royalty y deuda.'],
    ['fee', 'Custody / storage fee % a year', 'Custodia / almacenaje % anual', 0.01, 1, 'Paid by holders of custody receipts.', 'Lo pagan los titulares de certificados de custodia.'],
    ['use', 'Use value per unit', 'Valor de uso por unidad', 0.01, 1, 'Benefit of using or leasing the right.', 'Beneficio de usar o ceder el derecho.'],
    ['g', 'Asset value change % a year', 'Variación del valor % anual', 0.5, 0, 'Negative = depreciation or price fall.', 'Negativo = depreciación o caída de precio.']
  ];
  var cur = 7, F = null;
  function sel() { return CASES[cur]; }
  function load(i) { cur = i; F = JSON.parse(JSON.stringify(CASES[i].f)); buildForm(); calc(); caseFile(); }
  function buildForm() {
    var h = '';
    FIELDS.forEach(function (d) {
      var c = sel(), hide = (d[0] === 'rate' && !/rev|roy|debt/.test(c.rt)) || (d[0] === 'fee' && c.rt !== 'rcpt') || (d[0] === 'use' && c.rt !== 'use') || (/res|pay/.test(d[0]) && c.rt !== 'div');
      if (hide) return;
      h += '<label class="f' + (d[4] ? ' adv-only' : '') + '"><span>' + E(T(d[1], d[2])) + '</span><input data-k="' + d[0] + '" type="number" step="' + d[3] + '" value="' + F[d[0]] + '" inputmode="decimal"><small class="fh">' + E(T(d[5], d[6])) + '</small></label>';
    });
    $('uiF').innerHTML = h;
    $('uiRt').innerHTML = '<b>' + E(T(RT[sel().rt][0], RT[sel().rt][1])) + '</b> — ' + E(T(RT[sel().rt][2], RT[sel().rt][3]));
  }
  function g(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : 0; }
  function row(k, v, cls) { return '<div class="ui-r' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function calc() {
    var c = sel(), inv = Math.max(0, g('uiInv')), years = Math.max(1, Math.min(30, Math.round(g('uiYears')) || 1)), cit = g('uiCit'), wht = g('uiWht');
    var fr = +$('uiFreq').value || F.freq;
    var r = model(c, F, inv, years, cit, wht);
    var per = { 12: T('month', 'mes'), 4: T('quarter', 'trimestre'), 2: T('half-year', 'semestre'), 1: T('year', 'año') }[fr];
    var co = '';
    co += row(T('Capital raised by the issuer', 'Capital obtenido por el emisor'), money(r.raised), 'hi');
    co += row(T('Revenue', 'Ingresos'), money(F.rev));
    co += row(T('Costs (operating, maintenance, insurance, interest, depreciation)', 'Gastos (operativos, mantenimiento, seguros, intereses, amortización)'), '−' + money(r.costs));
    if (c.rt === 'rev' || c.rt === 'roy' || c.rt === 'debt') co += row(T(c.rt === 'debt' ? 'Coupons paid to unit holders' : 'Paid to unit holders off the top', c.rt === 'debt' ? 'Cupones pagados a los titulares' : 'Pagado a los titulares antes del beneficio'), '−' + money(r.pool));
    co += row(T('Profit before tax', 'Beneficio antes de impuestos'), money(r.coEBT));
    co += row(T('Corporate tax', 'Impuesto sobre Sociedades') + ' (' + num(cit, 1) + ' %)', '−' + money(r.tax));
    co += row(T('Profit after tax', 'Beneficio después de impuestos'), money(r.coNet), 'hi');
    if (c.rt === 'div') { if (r.reserve > 0) co += row(T('Reserves / reinvestment', 'Reservas / reinversión'), '−' + money(r.reserve)); co += row(T('Distributed to unit holders', 'Repartido a los titulares'), money(r.pool), 'hi'); }
    if (r.cash && r.pool > 0) {
      co += row(T('Owner (', 'Propietario (') + num(F.keep) + ' %) ' + T('gross', 'bruto'), money(r.ownPool));
      co += row(T('Investors (', 'Inversores (') + num(100 - F.keep) + ' %) ' + T('gross', 'bruto'), money(r.invPool));
      co += row(T('Withholding', 'Retención') + ' ' + num(wht, 1) + ' %: ' + T('owner / investors', 'propietario / inversores'), money(r.ownWht) + ' / ' + money(r.invWht));
      co += row(T('Received after withholding: owner / investors', 'Recibido tras retención: propietario / inversores'), money(r.ownPool - r.ownWht) + ' / ' + money(r.invPool - r.invWht), 'hi');
    } else co += row(T('Paid to unit holders', 'Pagado a los titulares'), T('nothing — the return is the price or the use', 'nada — la rentabilidad es el precio o el uso'));
    if (c.rt !== 'div' && r.cash) co += row(T('Kept by the company (owner’s equity)', 'Se queda en la empresa (patrimonio del propietario)'), money(r.retained));
    $('uiCo').innerHTML = co;
    var iv = '';
    iv += row(T('Units bought', 'Unidades adquiridas'), num(r.u, 4) + ' ' + E(c.sym));
    iv += row(T('Economic share', 'Participación económica'), pct(r.sh, 4));
    iv += row(T('Gross income a year', 'Ingresos brutos al año'), money(r.gross));
    if (r.wht) iv += row(T('Withholding (advance tax)', 'Retención (pago a cuenta)'), '−' + money(r.wht));
    if (r.feeCost) iv += row(T('Custody fee', 'Comisión de custodia'), '−' + money(r.feeCost));
    if (r.useV) iv += row(T('Use value', 'Valor de uso') + (F.once ? T(' (once)', ' (una vez)') : ''), money(r.useV));
    iv += row(T('Net a year / per ', 'Neto al año / por ') + per, money(r.net + (F.once ? 0 : r.useV)) + ' / ' + money((r.net + (F.once ? 0 : r.useV)) / fr), 'hi');
    iv += row(T('Monthly · quarterly equivalent', 'Equivalente mensual · trimestral'), money(r.net / 12) + ' · ' + money(r.net / 4));
    iv += row(T('Gross yield · estimated net yield', 'Rentabilidad bruta · neta estimada'), pct(r.yG) + ' · ' + pct(r.yN), 'hi');
    iv += row(T('Value of the units after ', 'Valor de las unidades tras ') + years + T(' years', ' años'), money(r.end));
    iv += row(T('Income received over ', 'Rendimientos cobrados en ') + years + T(' years', ' años'), money(r.cum));
    iv += row(T('Total result (income + value − investment)', 'Resultado total (rendimientos + valor − inversión)'), money(r.total), r.total < 0 ? 'neg' : 'hi');
    $('uiIv').innerHTML = iv;
    // scenarios
    var sc = [[T('Optimistic', 'Optimista'), 1.15, 3, 0], [T('Central', 'Central'), 1, 0, 0], [T('Adverse', 'Adverso'), .7, -10, 0], [T('Issuer fails', 'Quiebra del emisor'), 0, 0, 1]];
    var sh = '<table class="ui-t"><thead><tr><th></th><th>' + T('Revenue', 'Ingresos') + '</th><th>' + T('Net a year', 'Neto al año') + '</th><th>' + T('Total after ', 'Total tras ') + years + T(' y', ' a') + '</th></tr></thead><tbody>';
    sc.forEach(function (s) {
      var f2 = JSON.parse(JSON.stringify(F)); f2.rev = F.rev * s[1]; f2.g = F.g + s[2];
      var q = model(c, f2, inv, years, cit, wht);
      if (s[3]) { q.net = 0; q.total = -inv; }
      sh += '<tr' + (q.total < 0 ? ' class="neg"' : '') + '><td>' + s[0] + '</td><td>' + (s[3] ? '—' : money(f2.rev)) + '</td><td>' + money(q.net) + '</td><td>' + money(q.total) + '</td></tr>';
    });
    $('uiSc').innerHTML = sh + '</tbody></table><p class="fh">' + T('Optimistic: revenue +15 %, value +3 points a year. Adverse: revenue −30 %, value −10 points a year. Issuer fails: income stops and the units may be worth nothing; recovery depends on the contract, any security and the insolvency ranking.', 'Optimista: ingresos +15 %, valor +3 puntos al año. Adverso: ingresos −30 %, valor −10 puntos al año. Quiebra del emisor: los pagos se detienen y las unidades pueden no valer nada; lo que se recupere depende del contrato, las garantías y el orden de prelación del concurso.') + '</p>';
    window.__uaInvest = { sym: c.sym, invPool: r.invPool, ownPool: r.ownPool, pool: r.pool, cash: r.cash, perPayment: r.pool / fr, N: F.N, rt: c.rt };
    document.dispatchEvent(new Event('ua:invest'));
  }
  function caseFile() {
    var c = sel(), x = c.x, items = [
      [T('The asset', 'El activo'), T(c.n[0], c.n[1]) + ' · 1 ' + c.sym + ' = ' + E(c.u) + '. ' + T(x.model[0], x.model[1])],
      [T('How the issuer earns', 'Cómo gana el emisor'), T(x.iss[0], x.iss[1])],
      [T('How the investor earns', 'Cómo gana el inversor'), T(x.inv[0], x.inv[1])],
      [T('Investor rights', 'Derechos del inversor'), T(RT[c.rt][0], RT[c.rt][1]) + ': ' + T(RT[c.rt][2], RT[c.rt][3])],
      [T('Backing and custody', 'Respaldo y custodia'), T(x.back[0], x.back[1])],
      [T('Financial verification', 'Verificación financiera'), T(x.ver[0], x.ver[1])],
      [T('Sector risks', 'Riesgos del sector'), T(x.risk[0], x.risk[1])]
    ];
    $('uiCase').innerHTML = items.map(function (it) { return '<div><h4>' + E(it[0]) + '</h4><p>' + E(it[1]) + '</p></div>'; }).join('');
  }

  // ---------- currencies: oracle demo ----------
  function curCalc() {
    var amt = g('ucAmt'), to = $('ucTo').value, dev = g('ucDev');
    var s = ['ucS1', 'ucS2', 'ucS3'].map(g).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
    var out = $('ucOut');
    if (to === 'EUR') { out.className = 'ui-res ok'; out.innerHTML = T('Paid in the contract currency: ', 'Pagado en la moneda del contrato: ') + '<b>' + num(amt, 2) + ' EUR</b>. ' + T('No conversion, no price source needed.', 'Sin conversión ni fuente de precios.'); return; }
    if (s.length < 3) { out.className = 'ui-res bad'; out.textContent = T('Three independent prices are needed.', 'Se necesitan tres precios independientes.'); return; }
    var med = s[1], spread = (s[2] - s[0]) / med * 100;
    if (spread > dev) { out.className = 'ui-res bad'; out.innerHTML = T('Refused: the sources disagree by ', 'Rechazado: las fuentes difieren un ') + num(spread, 2) + ' % (' + T('limit', 'límite') + ' ' + num(dev, 2) + ' %). ' + T('The payment waits for a later round instead of using a price that may be manipulated.', 'El pago espera a una ronda posterior en lugar de usar un precio que podría estar manipulado.'); return; }
    out.className = 'ui-res ok';
    out.innerHTML = T('Median price ', 'Precio mediano ') + num(med, 6) + ' ' + to + '/EUR · ' + T('spread ', 'dispersión ') + num(spread, 2) + ' % ≤ ' + num(dev, 2) + ' % → ' + T('pay ', 'pagar ') + '<b>' + num(amt * med, to === 'SOST' ? 8 : 2) + ' ' + to + '</b>. ' + T('The three quotes and the median are recorded with the payment so anyone can recheck it.', 'Las tres cotizaciones y la mediana se guardan con el pago para que cualquiera pueda recomprobarlo.');
  }

  // ---------- distribution: Merkle snapshot demo ----------
  var ledger = null, D = null;
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function sha(s) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(hex); }
  function pair(a, b) { return sha(a < b ? a + b : b + a); }
  async function tree(leaves) {
    var lv = [leaves.slice()];
    while (lv[lv.length - 1].length > 1) {
      var p = lv[lv.length - 1], n = [];
      for (var i = 0; i < p.length; i += 2) n.push(i + 1 < p.length ? await pair(p[i], p[i + 1]) : p[i]);
      lv.push(n);
    }
    return lv;
  }
  function proof(lv, i) { var pr = []; for (var l = 0; l < lv.length - 1; l++) { var s = i ^ 1; if (s < lv[l].length) pr.push(lv[l][s]); i >>= 1; } return pr; }
  async function verify(leaf, pr, root) { var h = leaf; for (var k = 0; k < pr.length; k++) h = await pair(h, pr[k]); return h === root; }
  async function distBuild() {
    if (!(window.crypto && crypto.subtle)) { $('udOut').textContent = T('This demo needs a secure (https) page for SHA-256.', 'Esta demo necesita una página segura (https) para SHA-256.'); return; }
    var inv = window.__uaInvest || {}, total = g('udAmt'), h = Math.max(1, Math.round(g('udH')));
    var hold = ledger && ledger.total > 0 ? ledger.rows : [['ISSUER', 54000], ['A', 20000], ['B', 10000], ['C', 6000]];
    var sym = ledger && ledger.total > 0 ? ledger.symbol : (inv.sym || 'PORTX');
    var units = hold.reduce(function (a, r) { return a + r[1]; }, 0);
    var rows = hold.filter(function (r) { return r[1] > 0; }).map(function (r) { return { who: r[0], u: r[1], amt: Math.floor(total * r[1] / units * 100) / 100 }; });
    var leaves = []; for (var i = 0; i < rows.length; i++) leaves.push(await sha(['SOST-UA-DIST-v0', sym, 'h' + h, rows[i].who, rows[i].u, rows[i].amt.toFixed(2)].join('|')));
    var lv = await tree(leaves);
    D = { rows: rows, leaves: leaves, lv: lv, root: lv[lv.length - 1][0], claimed: {}, sym: sym, h: h, src: ledger && ledger.total > 0 };
    distDraw(T('Snapshot taken. Only the 32-byte root would be published; each holder later proves their line.', 'Instantánea tomada. Solo se publicaría la raíz de 32 bytes; cada titular demuestra después su línea.'), 'ok');
  }
  function distDraw(msg, cls) {
    if (!D) return;
    var lbl = { ISSUER: T('Issuer', 'Emisor'), A: T('Holder A', 'Titular A'), B: T('Holder B', 'Titular B'), C: T('Holder C', 'Titular C') };
    var h = '<p class="fh">' + (D.src ? T('Holders taken from the Studio’s virtual wallets above.', 'Titulares tomados de las carteras virtuales del Studio de arriba.') : T('Sample holders (create the asset in the Studio above to use your own wallets).', 'Titulares de ejemplo (crea el activo en el Studio de arriba para usar tus propias carteras).')) + '</p>';
    h += '<div class="ud-root"><span>' + T('Merkle root at height ', 'Raíz Merkle a la altura ') + D.h + '</span><code>' + D.root + '</code></div><table class="ui-t"><thead><tr><th>' + T('Holder', 'Titular') + '</th><th>' + E(D.sym) + '</th><th>' + T('Amount', 'Importe') + '</th><th>' + T('Status', 'Estado') + '</th><th></th></tr></thead><tbody>';
    D.rows.forEach(function (r, i) { h += '<tr><td>' + E(lbl[r.who] || r.who) + '</td><td>' + num(r.u, 4) + '</td><td>' + num(r.amt, 2) + '</td><td>' + (D.claimed[i] ? '<span class="ok">' + T('PAID', 'PAGADO') + '</span>' : T('pending', 'pendiente')) + '</td><td><button type="button" class="uas-btn" data-claim="' + i + '">' + T('Claim', 'Cobrar') + '</button></td></tr>'; });
    h += '</tbody></table><div class="uas-bad" style="margin-top:8px"><button type="button" data-forge="1">' + T('Claim a forged amount (×10)', 'Cobrar un importe falsificado (×10)') + '</button></div>';
    $('udTbl').innerHTML = h;
    var o = $('udOut'); o.className = 'ui-res ' + (cls || ''); o.innerHTML = msg || '';
  }
  async function claim(i, forge) {
    var r = D.rows[i], amt = forge ? r.amt * 10 : r.amt;
    var leaf = await sha(['SOST-UA-DIST-v0', D.sym, 'h' + D.h, r.who, r.u, amt.toFixed(2)].join('|'));
    var pr = proof(D.lv, i), ok = await verify(leaf, pr, D.root);
    if (!ok) return distDraw(T('Refused: the proof does not lead to the published root — the amount or the holder was altered.', 'Rechazado: la prueba no lleva a la raíz publicada — se alteró el importe o el titular.'), 'bad');
    if (D.claimed[i]) return distDraw(T('Refused: this line was already paid (its claim marker is spent). No double payment.', 'Rechazado: esta línea ya se pagó (su marca de cobro está gastada). Sin pago doble.'), 'bad');
    D.claimed[i] = 1;
    distDraw(T('Paid ', 'Pagado ') + num(amt, 2) + '. ' + T('Proof checked: ', 'Prueba comprobada: ') + pr.length + T(' hashes instead of the whole holder list.', ' hashes en lugar de la lista completa de titulares.') + (adv() ? '<br><code>leaf ' + leaf.slice(0, 32) + '…</code>' : ''), 'ok');
  }

  // ---------- per-example dossier under the video (same data as the simulator) ----------
  var BURN = {
    div: ['BURN would be used if the company buys units back and cancels them; it reduces the units in circulation, so each remaining unit gets a larger share.', 'BURN se usaría si la empresa recompra unidades y las cancela; reduce las unidades en circulación, así que a cada unidad restante le corresponde una parte mayor.'],
    rev: ['BURN would retire units bought back by the operator; the revenue percentage is then shared among fewer units.', 'BURN retiraría unidades recompradas por el operador; el porcentaje de ingresos se reparte entonces entre menos unidades.'],
    roy: ['BURN would retire royalty units bought back by the mine; the royalty percentage itself is fixed by the contract.', 'BURN retiraría unidades de regalía recompradas por la mina; el porcentaje de la regalía lo fija el contrato.'],
    debt: ['At maturity the principal is repaid and the units are BURNED: the debt no longer exists.', 'Al vencimiento se devuelve el principal y las unidades se QUEMAN: la deuda deja de existir.'],
    rcpt: ['When a holder redeems units for the physical goods, those units are BURNED so the receipts in circulation keep matching what is in custody.', 'Cuando un titular canjea unidades por el bien físico, esas unidades se QUEMAN para que los certificados en circulación sigan cuadrando con lo custodiado.'],
    use: ['When the right is used (hours consumed, water delivered), the units are BURNED, so the outstanding prepaid rights are public.', 'Cuando se usa el derecho (horas consumidas, agua entregada), las unidades se QUEMAN, de modo que los derechos prepagados pendientes son públicos.']
  };
  var RIGHTS = {
    div: [['A share of the profit the company decides to distribute, pro rata to the units held.', 'Una parte del beneficio que la empresa decida repartir, en proporción a las unidades.'],
          ['No right to force a distribution: reserves and the payout ratio are decided by the issuer under the contract.', 'Ningún derecho a forzar el reparto: las reservas y el porcentaje repartido los decide el emisor según el contrato.'],
          ['On liquidation, the residual value after all creditors, if the contract grants it.', 'En liquidación, el valor residual tras pagar a todos los acreedores, si el contrato lo concede.']],
    rev: [['{r} % of the revenue, paid before the operator’s costs and profit.', 'El {r} % de los ingresos, pagado antes de los costes y del beneficio del operador.'],
          ['Information on the revenue figures the percentage is calculated on.', 'Información sobre las cifras de ingresos sobre las que se calcula el porcentaje.']],
    roy: [['{r} % of the gross sales of the product, whatever the operator’s costs.', 'El {r} % de las ventas brutas del producto, sean cuales sean los costes del operador.'],
          ['No ownership of the mine or the product: only the royalty claim.', 'Ninguna propiedad sobre la mina ni el producto: solo el derecho a la regalía.']],
    debt: [['A coupon of {r} % a year on the principal.', 'Un cupón del {r} % anual sobre el principal.'],
           ['Repayment of the principal at maturity; the units are burned when repaid.', 'Devolución del principal al vencimiento; las unidades se queman al devolverse.'],
           ['Creditor rank and any security over the asset as written in the bond terms.', 'Rango de acreedor y garantías sobre el activo según las condiciones del bono.']],
    rcpt: [['Redeem each unit for the stated quantity held by the custodian.', 'Canjear cada unidad por la cantidad indicada que guarda el custodio.'],
           ['No income: the return is only the change in price, minus custody fees.', 'Sin ingresos: el rendimiento es solo la variación del precio, menos la custodia.']],
    use: [['Use the service or resource the units represent (hours, volume, access).', 'Usar el servicio o recurso que representan las unidades (horas, volumen, acceso).'],
          ['No cash payment and no share of the operator’s profit.', 'Ningún pago en dinero ni participación en el beneficio del operador.']]
  };
  var FREQ = { 1: ['once a year', 'una vez al año'], 2: ['twice a year', 'dos veces al año'], 4: ['every quarter', 'cada trimestre'], 12: ['every month', 'cada mes'] };
  var PAY = {
    div: ['Dividends', 'Dividendos', 'Paid {f}, only if there is distributable profit after tax and reserves; a bad year can mean zero.', 'Se pagan {f}, solo si hay beneficio repartible tras impuestos y reservas; un mal año puede significar cero.'],
    rev: ['Revenue-share payments', 'Pagos por participación en ingresos', 'Paid {f} as a fixed percentage of the revenue actually collected.', 'Se pagan {f} como porcentaje fijo de los ingresos realmente cobrados.'],
    roy: ['Royalties', 'Royalties (regalías)', 'Paid {f} on the gross sales of the period; no sales means no royalty.', 'Se pagan {f} sobre las ventas brutas del periodo; sin ventas no hay regalía.'],
    debt: ['Interest (coupons) and principal', 'Intereses (cupones) y principal', 'Coupons are paid {f}; the principal is repaid at maturity.', 'Los cupones se pagan {f}; el principal se devuelve al vencimiento.'],
    rcpt: ['Redemption', 'Canje', 'No periodic payments: the holder can redeem the units for the goods held in custody (paying delivery costs).', 'Sin pagos periódicos: el titular puede canjear las unidades por los bienes en custodia (pagando el envío).'],
    use: ['Use rights', 'Derechos de uso', 'No payments: the units are redeemed for the service; used units are burned.', 'Sin pagos: las unidades se canjean por el servicio; las usadas se queman.']
  };
  function dossier() {
    var box = $('uaExCase'); if (!box) return;
    var sym = ($('sSym') || {}).value, c = null; for (var i = 0; i < CASES.length; i++) if (CASES[i].sym === sym) c = CASES[i];
    if (!c) { box.innerHTML = ''; return; }
    var f = c.f, x = c.x, pol = +(($('sPol') || {}).value || 0), dec = +(($('sDec') || {}).value || 0);
    var hold = 10000, inv = hold * f.price, r = model(c, f, inv, 5, 25, 19), per = f.N ? r.pool / f.N : 0;
    var M = function (v, d) { var k = CUR; CUR = 'EUR'; var o = money(v, d); CUR = k; return o; };
    var rows = function (a) { return '<table class="ui-t">' + a.map(function (q) { return '<tr' + (q[2] ? ' class="' + q[2] + '"' : '') + '><td>' + q[0] + '</td><td>' + q[1] + '</td></tr>'; }).join('') + '</table>'; };
    var sec = function (t, body, open) { return '<details' + (open ? ' open' : '') + '><summary>' + E(t) + '</summary><div class="uax-b">' + body + '</div></details>'; };
    var p = function (en, es) { return '<p>' + E(T(en, es)) + '</p>'; };
    var h = '';
    h += sec(T('Business model', 'Modelo de negocio'), p(x.model[0], x.model[1]), true);
    h += sec(T('What is tokenized?', '¿Qué se tokeniza?'), '<p><b>' + E(T(RT[c.rt][0], RT[c.rt][1])) + '.</b> ' + E(T(RT[c.rt][2], RT[c.rt][3])) + '</p>' + p('1 ' + c.sym + ' = ' + c.u + '. Holding a unit is not legal ownership of the ' + c.n[0].toLowerCase() + ': the rights come only from the contract whose hash is fixed in the asset definition.', '1 ' + c.sym + ' = ' + c.u + '. Tener una unidad no es ser propietario jurídico del ' + c.n[1].toLowerCase() + ': los derechos vienen solo del contrato cuyo hash queda fijado en la definición del activo.'));
    var R = RIGHTS[c.rt], fq = FREQ[f.freq] || FREQ[1];
    h += sec(T('Holder rights', 'Derechos del titular'), '<ul class="ui-list">' + R.map(function (q) { return '<li>' + E(T(q[0].replace('{r}', num(f.rate)), q[1].replace('{r}', num(f.rate)))) + '</li>'; }).join('') + '</ul>' +
      p('Rights not written in the contract do not exist: voting, information or liquidation rights must be stated there.', 'Los derechos que no estén escritos en el contrato no existen: el voto, la información o la liquidación deben figurar en él.'));
    var own = [[T('Capital raised from investors (financing, not profit)', 'Capital obtenido de los inversores (financiación, no beneficio)'), M(r.raised)],
      [T('Units kept by the owner', 'Unidades que conserva el propietario'), num(f.keep) + ' %']];
    if (r.cash) {
      if (r.ownPool) own.push([T('Owner’s share of the payments to holders', 'Parte del propietario en los pagos a titulares'), M(r.ownPool)]);
      own.push([c.rt === 'div' ? T('Profit kept in the company (reserves and not distributed)', 'Beneficio que queda en la empresa (reservas y no repartido)') : T('Profit after tax and after paying holders', 'Beneficio después de impuestos y de pagar a los titulares'), M(r.retained)]);
    } else own.push([T('Income of the operator', 'Ingresos del operador'), c.rt === 'use' ? T('sales of the service or resource', 'ventas del servicio o recurso') : T('custody and storage fees', 'comisiones de custodia y almacenaje')]);
    h += sec(T('How the owner earns', 'Cómo gana dinero el propietario'), rows(own) + p('The money raised is a liability or a sale of rights, never income: it must be used for the project described in the contract.', 'El dinero obtenido es un pasivo o una venta de derechos, nunca un ingreso: debe destinarse al proyecto descrito en el contrato.'));
    var invr = r.cash ? [[T('Gross payment to a holder of ', 'Pago bruto a un titular de ') + num(hold) + ' ' + E(c.sym), M(r.gross)],
        [T('Withholding 19 % (illustrative)', 'Retención del 19 % (ilustrativa)'), '−' + M(r.wht)], [T('Net a year', 'Neto al año'), M(r.gross - r.wht - r.feeCost), 'hi'],
        [T('Net yield on ', 'Rendimiento neto sobre ') + M(inv), (inv ? (100 * (r.gross - r.wht - r.feeCost) / inv).toFixed(2) : '0') + ' %']]
      : [[T('Cash income', 'Ingresos en dinero'), T('none', 'ninguno')], [T('Possible gain', 'Ganancia posible'), c.rt === 'use' ? T('the use value of the service', 'el valor de uso del servicio') : T('only a rise in the price of the underlying', 'solo una subida del precio del subyacente')]];
    h += sec(T('How the investor could earn', 'Cómo podría obtener ingresos el inversor'), rows(invr) + p(x.inv[0], x.inv[1]) + p('Selling the units later may give a gain or a loss; there may be no buyer at all.', 'Vender las unidades más adelante puede dar ganancia o pérdida; puede que no haya comprador.'));
    h += sec(T('Token issuance (fictional figures)', 'Emisión (cifras ficticias)'), rows([
      [T('Value of the asset or project', 'Valor del activo o proyecto'), M(f.val)],
      [T('Maximum units', 'Unidades máximas'), num(f.N) + ' ' + E(c.sym) + (dec ? ' · ' + dec + T(' decimals', ' decimales') : '')],
      [T('Indicative price per unit', 'Precio orientativo por unidad'), M(f.price, 2)],
      [T('Policy', 'Política'), pol ? 'CAPPED_REISSUABLE' : 'FIXED'],
      [T('Kept by the owner / offered', 'Conservado / ofrecido'), num(f.keep) + ' % / ' + num(100 - f.keep) + ' %'],
      [T('Capital raised (financing, not profit)', 'Capital obtenido (financiación, no beneficio)'), M(r.raised), 'hi']]) + p(x.iss[0], x.iss[1]));
    h += sec(T('Operating costs (a year, fictional)', 'Costes de explotación (al año, ficticios)'), rows([
      [T('Operating expenses', 'Gastos operativos'), M(f.opex)], [T('Maintenance', 'Mantenimiento'), M(f.mnt)], [T('Insurance', 'Seguros'), M(f.ins)],
      [T('Interest on debt', 'Intereses de la deuda'), M(f.intr)], [T('Depreciation', 'Amortización'), M(f.dep)], [T('Total', 'Total'), M(r.costs), 'hi']]));
    h += sec(T('Taxes (illustrative rates)', 'Impuestos (tipos ilustrativos)'), rows(r.cash ? [
      [T('Corporate tax 25 % on the company’s profit', 'Impuesto sobre Sociedades 25 % sobre el beneficio de la empresa'), M(r.tax)],
      [T('Withholding 19 % on what a holder of ', 'Retención del 19 % sobre lo que cobra un titular de ') + num(hold) + T(' units receives', ' unidades'), M(r.wht)]] : [
      [T('Corporate tax on the operator', 'Impuesto sobre Sociedades del operador'), T('on its own fees or sales', 'sobre sus propias comisiones o ventas')],
      [T('Holder', 'Titular'), T('taxed on the gain when selling or redeeming', 'tributa por la ganancia al vender o canjear')]]) +
      p('Withholding is a payment on account, not the final tax: the holder declares the income in their own return. Rates depend on the country and date (example: Spain, AEAT 2026 withholding table) and can be changed in the simulator. No personal data is ever written on the chain.', 'La retención es un pago a cuenta, no la tributación definitiva: el titular declara la renta en su propia declaración. Los tipos dependen del país y la fecha (ejemplo: España, cuadro de retenciones de la AEAT 2026) y se pueden cambiar en el simulador. Nunca se escriben datos personales en la cadena.'));
    h += sec(T(PAY[c.rt][0], PAY[c.rt][1]), p(PAY[c.rt][2].replace('{f}', fq[0]), PAY[c.rt][3].replace('{f}', fq[1])) +
      p('Not guaranteed: even payments calculated on gross revenue (royalties, revenue shares) stop if there are no sales, if the issuer does not pay or if it becomes insolvent.', 'No está garantizado: incluso los pagos calculados sobre ingresos brutos (royalties, participación en ingresos) se detienen si no hay ventas, si el emisor no paga o si entra en insolvencia.'));
    var rev;
    if (r.cash) {
      var lines = [[T('Revenue', 'Ingresos'), M(f.rev)], [T('Operating and other costs', 'Gastos operativos y otros'), '−' + M(r.costs)]];
      if (c.rt !== 'div') lines.push([T(c.rt === 'debt' ? 'Coupons to holders' : 'Paid to holders (before profit)', c.rt === 'debt' ? 'Cupones a los titulares' : 'Pagado a titulares (antes del beneficio)'), M(r.pool), 'hi']);
      lines.push([T('Profit before tax', 'Beneficio antes de impuestos'), M(r.coEBT)], [T('Corporate tax 25 % (illustrative)', 'Impuesto sobre Sociedades 25 % (ilustrativo)'), '−' + M(r.tax)], [T('Profit after tax', 'Beneficio después de impuestos'), M(r.coNet)]);
      if (c.rt === 'div') { if (r.reserve) lines.push([T('Reserves', 'Reservas'), '−' + M(r.reserve)]); lines.push([T('Distributed to holders', 'Repartido a los titulares'), M(r.pool), 'hi']); }
      lines.push([T('Per unit per year', 'Por unidad al año'), M(per, 4)], [T('Holder of ', 'Titular de ') + num(hold) + ' ' + E(c.sym) + T(': gross / after 19 % withholding', ': bruto / tras retención del 19 %'), M(r.gross) + ' / ' + M(r.gross - r.wht), 'hi']);
      rev = rows(lines);
    } else {
      rev = rows([[T('Cash income for holders', 'Rendimientos en dinero para los titulares'), T('none', 'ninguno')],
        [c.rt === 'use' ? T('Use value per unit', 'Valor de uso por unidad') : T('Custody / storage cost a year', 'Coste anual de custodia / almacenaje'), c.rt === 'use' ? M(f.use, 2) + (f.once ? T(' (once)', ' (una vez)') : T(' a year', ' al año')) : num(f.fee, 2) + ' %'],
        [T('Holder of ', 'Titular de ') + num(hold) + ' ' + E(c.sym), c.rt === 'use' ? M(r.useV) + T(' of use value', ' de valor de uso') : '−' + M(r.feeCost) + T(' a year; gain or loss only from the price', ' al año; ganancia o pérdida solo por el precio')]]);
    }
    h += sec(T('Numeric example (fictional)', 'Ejemplo económico (ficticio)'), rev + p('Nothing here is guaranteed. Even payments calculated on gross revenue (royalties, revenue shares) can stop: no sales, non-payment or insolvency of the issuer.', 'Nada de esto está garantizado. Incluso los pagos calculados sobre ingresos brutos (royalties, participación en ingresos) pueden detenerse: falta de ventas, impago o insolvencia del emisor.'));
    h += sec(T('Blockchain operations', 'Operaciones en la blockchain'), '<ul class="ui-list">' +
      '<li><b>GENESIS</b> — ' + E(T((pol ? 'Creates the first units (up to ' : 'Creates all ') + num(f.N) + ' ' + c.sym + (pol ? ') and an ISSUE_AUTH output' : ' at once; the supply can never grow') + '. The definition, with the contract hash, is fixed for ever.', (pol ? 'Crea las primeras unidades (hasta ' : 'Crea las ') + num(f.N) + ' ' + c.sym + (pol ? ') y una salida ISSUE_AUTH' : ' de una vez; el suministro nunca puede crecer') + '. La definición, con el hash del contrato, queda fijada para siempre.')) + '</li>' +
      '<li><b>ISSUE</b> — ' + E(pol ? T('Only the holder of ISSUE_AUTH can add units, never above the maximum; it can be sealed for ever.', 'Solo quien tiene ISSUE_AUTH puede añadir unidades, nunca por encima del máximo; se puede sellar para siempre.') : T('Not possible: the asset is FIXED.', 'No es posible: el activo es FIXED.')) + '</li>' +
      '<li><b>TRANSFER</b> — ' + E(T('Units move between wallets like SOST; the network fee is paid in SOST; the payment for the units may be in another currency.', 'Las unidades pasan de una cartera a otra como SOST; la comisión de red se paga en SOST; el pago por las unidades puede hacerse en otra moneda.')) + '</li>' +
      '<li><b>BURN</b> — ' + E(T(BURN[c.rt][0], BURN[c.rt][1])) + ' ' + E(T('Burning units never destroys the physical asset.', 'Quemar unidades nunca destruye el activo físico.')) + '</li></ul>');
    h += sec(T('Backing verification', 'Verificación del respaldo'), p('Evidence: ' + x.back[0], 'Pruebas: ' + x.back[1]) + p(x.ver[0], x.ver[1]) + p('The blockchain cannot check by itself that the asset exists, that the figures are complete or that the contract will be honoured; that depends on external sources, audits and the courts.', 'La blockchain no puede comprobar por sí sola que el activo exista, que las cifras estén completas ni que se cumpla el contrato; eso depende de fuentes externas, auditorías y tribunales.'));
    h += sec(T('Specific risks', 'Riesgos específicos'), p(x.risk[0], x.risk[1]) + p(/div|rev|roy|debt/.test(c.rt) ? 'Units with profit, revenue, royalty or debt rights are likely to be financial instruments: an offer to the public needs a prospectus or an exemption, and trading may need authorized entities.' : 'Custody receipts and use rights may fall outside securities law, but consumer, custody, commodity and anti-money-laundering rules still apply.', /div|rev|roy|debt/.test(c.rt) ? 'Las unidades con derechos sobre beneficios, ingresos, regalías o deuda probablemente son instrumentos financieros: una oferta al público requiere folleto o exención, y su negociación puede exigir entidades autorizadas.' : 'Los certificados de custodia y los derechos de uso pueden quedar fuera de la ley de valores, pero siguen aplicando las normas de consumo, custodia, materias primas y prevención del blanqueo.'));
    h += '<p class="uax-go"><a href="#invest" data-case="' + E(c.sym) + '">' + E(T('Change the figures in the investment simulator →', 'Cambia las cifras en el simulador de inversión →')) + '</a></p>';
    box.innerHTML = h;
  }

  // ---------- wiring ----------
  function setMode(m) { document.body.dataset.uamode = m; document.querySelectorAll('.uas-mode button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.mode === m)); }); }
  function tab(k) {
    document.querySelectorAll('#uiTabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.t === k)); });
    document.querySelectorAll('#invest .ui-p').forEach(function (p) { p.hidden = p.dataset.p !== k; });
  }
  function init() {
    var s = $('uiCase'); if (!s) return;
    $('uiSel').innerHTML = CASES.map(function (c, i) { return '<option value="' + i + '">' + E(c.sym) + ' — ' + E(T(c.n[0], c.n[1])) + '</option>'; }).join('');
    $('uiSel').value = String(cur);
    $('uiSel').addEventListener('change', function () { load(+this.value); $('uiFreq').value = String(F.freq); calc(); });
    $('uiF').addEventListener('input', function (e) { var k = e.target.dataset && e.target.dataset.k; if (!k) return; var v = parseFloat(e.target.value); F[k] = isFinite(v) ? v : 0; calc(); });
    ['uiInv', 'uiYears', 'uiCit', 'uiWht', 'uiFreq'].forEach(function (id) { $(id).addEventListener('input', calc); });
    $('uiCurSel').addEventListener('change', function () { CUR = this.value; calc(); });
    $('uiReset').addEventListener('click', function () { $('uiInv').value = 10000; $('uiYears').value = 5; $('uiCit').value = 25; $('uiWht').value = 19; load(cur); $('uiFreq').value = String(F.freq); calc(); });
    document.getElementById('uiTabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-t]'); if (b) tab(b.dataset.t); });
    document.querySelector('#invest').addEventListener('click', function (e) {
      var m = e.target.closest('.uas-mode button'); if (m) { setMode(m.dataset.mode); buildForm(); calc(); }
      var c = e.target.closest('[data-claim]'); if (c) claim(+c.dataset.claim, false);
      var f = e.target.closest('[data-forge]'); if (f && D) claim(D.rows.length > 1 ? 1 : 0, true);
    });
    ['ucAmt', 'ucTo', 'ucS1', 'ucS2', 'ucS3', 'ucDev'].forEach(function (id) { $(id).addEventListener('input', curCalc); $(id).addEventListener('change', curCalc); });
    $('udBuild').addEventListener('click', distBuild);
    document.addEventListener('ua:ledger', function (e) { ledger = e.detail; });
    document.addEventListener('ua:invest', function () { var i = window.__uaInvest; if (i && i.cash && $('udAmt') && !$('udAmt').dataset.touched) $('udAmt').value = Math.round(i.perPayment * 100) / 100; });
    $('udAmt').addEventListener('input', function () { this.dataset.touched = '1'; });
    document.addEventListener('ua:example', dossier);
    document.addEventListener('click', function (e) { var a = e.target.closest('[data-case]'); if (!a) return; for (var i = 0; i < CASES.length; i++) if (CASES[i].sym === a.dataset.case) { $('uiSel').value = String(i); load(i); $('uiFreq').value = String(F.freq); calc(); tab('sim'); } });
    document.addEventListener('ua:example', function () { var sym = ($('sSym') || {}).value; for (var i = 0; i < CASES.length; i++) if (CASES[i].sym === sym) { $('uiSel').value = String(i); load(i); $('uiFreq').value = String(F.freq); calc(); break; } });
    document.addEventListener('sost:lang', function () { $('uiSel').innerHTML = CASES.map(function (c, i) { return '<option value="' + i + '">' + E(c.sym) + ' — ' + E(T(c.n[0], c.n[1])) + '</option>'; }).join(''); $('uiSel').value = String(cur); buildForm(); calc(); caseFile(); curCalc(); if (D) distDraw('', ''); dossier(); });
    var s0 = ($('sSym') || {}).value; for (var j = 0; j < CASES.length; j++) if (CASES[j].sym === s0) cur = j;
    $('uiSel').value = String(cur); load(cur); $('uiFreq').value = String(F.freq); calc(); curCalc(); tab('sim'); dossier();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
