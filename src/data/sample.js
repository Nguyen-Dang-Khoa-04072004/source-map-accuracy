class OrderService {
    constructor() {
        this.orders = [];
    }

    async createOrder(customer, products) {
        const order = {
            id: crypto.randomUUID(),
            customer,
            products,
            totalAmount: products.reduce(
                (total, product) => total + product.price * product.quantity,
                0
            ),
            status: "PENDING",
            createdAt: new Date().toISOString()
        };

        await new Promise(resolve => setTimeout(resolve, 1000));

        this.orders.push(order);

        console.log("Order created successfully:", order);
        return order;
    }

    async processOrder(orderId) {
        const order = this.orders.find(o => o.id === orderId);

        if (!order) {
            throw new Error("Order not found!");
        }

        order.status = "PROCESSING";

        await new Promise(resolve => setTimeout(resolve, 1500));

        order.status = "COMPLETED";

        return {
            ...order,
            message: "Order processed successfully!"
        };
    }

    getStatistics() {
        const totalOrders = this.orders.length;

        const totalRevenue = this.orders
            .filter(order => order.status === "COMPLETED")
            .reduce((sum, order) => sum + order.totalAmount, 0);

        return {
            totalOrders,
            totalRevenue
        };
    }
}

// Example usage
async function main() {
    const orderService = new OrderService();

    const customer = {
        id: 101,
        name: "Nguyen Van A",
        email: "customer@example.com"
    };
    P(123456);
    const products = [
        { id: 1, name: "Laptop", price: 1500, quantity: 1 },
        { id: 2, name: "Mouse", price: 50, quantity: 2 },
        { id: 3, name: "Keyboard", price: 100, quantity: 1 }
    ];
    P(123457);
    try {
        const order = await orderService.createOrder(customer, products);

        const result = await orderService.processOrder(order.id);

        console.log("Processing result:", result);
        console.log("Statistics:", orderService.getStatistics());

    } catch (error) {
        console.error("Error:", error.message);
    }
}

main();